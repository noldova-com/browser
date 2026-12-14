/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { FiltersEngine } from "@ghostery/adblocker";

// The ad blocker's filter lists as an update keeps them in the app's data folder, so a test blocks by rules of its own and nothing is
// downloaded: the module reads them once blocking is on, and updates them only a day after their time.
export class StoredFilters {
  private static readonly FOLDER: readonly string[] = ["work", "browser", "filters"];
  private static readonly SCRIPTLETS: string = JSON.stringify({
    redirects: [],
    scriptlets: [{ name: "mark.js", aliases: [], body: "function (name) { globalThis[name] = true; }", dependencies: [] }]
  });

  public static async writeAsync(dataDirectory: string, rules: readonly string[]): Promise<void> {
    const engine = FiltersEngine.parse(rules.join("\n"), { enableCompression: false, loadExtendedSelectors: false });
    engine.updateResources(StoredFilters.SCRIPTLETS, "e2e");
    const folder = path.join(dataDirectory, ...StoredFilters.FOLDER);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, `filters-${Date.now()}.bin`), engine.serialize());
  }
}
