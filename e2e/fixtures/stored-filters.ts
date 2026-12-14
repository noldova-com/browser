/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import path from "node:path";
import { Worker } from "node:worker_threads";

import type { FilterStoring } from "./filter-storing.ts";
import { TestAppLayout } from "./test-app-layout.ts";

// The ad blocker's filter lists as an update keeps them in the app's data folder, so a test blocks by rules of its own and nothing is
// downloaded: the module reads them once blocking is on, and updates them only a day after their time.
export class StoredFilters {
  private static readonly MODULE_FOLDER: string = path.join(TestAppLayout.APP_FOLDER, "node_modules", "@noldova", "browser");
  private static readonly WORK_FOLDER: readonly string[] = ["work", "browser"];
  private static readonly STALE_AHEAD: number = 60_000;
  private static readonly SCRIPTLETS: string = JSON.stringify({
    redirects: [],
    scriptlets: [
      { name: "mark.js", aliases: [], body: "function (name) { globalThis[name] = true; }", dependencies: [] },
      { name: "keep.js", aliases: [], body: "function (...values) { (globalThis.kept ??= []).push(values); }", dependencies: [] },
      { name: "write.js", aliases: ["w.js"], body: "function (...values) { (globalThis.kept ??= []).push(['trusted', ...values]); }", dependencies: [], requiresTrust: true }
    ]
  });

  // The first rules stand for a list the module trusts, the others for one it doesn't, which the module reads before it.
  public static writeAsync(dataDirectory: string, rules: readonly string[], others: readonly string[] = []): Promise<void> {
    return StoredFilters.runAsync(dataDirectory, [{ text: others.join("\n"), isTrusted: false }, { text: rules.join("\n"), isTrusted: true }], []);
  }

  // Files newer than those, as a version with other scriptlets and one before the names had a key would have left them.
  public static writeStaleAsync(dataDirectory: string, rules: readonly string[]): Promise<void> {
    const time = Date.now() + StoredFilters.STALE_AHEAD;
    return StoredFilters.runAsync(dataDirectory, [{ text: rules.join("\n"), isTrusted: true }], [`filters-${time}-${"0".repeat(64)}.bin`, `filters-${time + 1}.bin`]);
  }

  private static async runAsync(dataDirectory: string, lists: FilterStoring["lists"], staleNames: readonly string[]): Promise<void> {
    const workFolder = path.join(dataDirectory, ...StoredFilters.WORK_FOLDER);
    const workerData: FilterStoring = { lists, scriptlets: StoredFilters.SCRIPTLETS, moduleFolder: StoredFilters.MODULE_FOLDER, workFolder, staleNames };
    await once(new Worker(new URL("filter-storing.worker.ts", import.meta.url), { workerData }), "exit");
  }
}
