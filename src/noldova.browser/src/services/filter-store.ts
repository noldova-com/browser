/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ScriptletSource } from "../models/scriptlet-source.ts";
import { StoredFilters } from "../models/stored-filters.ts";
import { Resources } from "../resources.ts";
import { AdBlockEngine } from "./ad-block-engine.ts";

// Each update is a file of its own, named by its time and put in place whole, so a stopped write never takes the last good one's place.
// The name also holds a key of the scriptlets and the rules the engine was built by, so one built by another version is never read.
export class FilterStore {
  private readonly readFolderAsync: () => Promise<string>;
  private readonly source: ScriptletSource;

  public constructor(readFolderAsync: () => Promise<string>, source: ScriptletSource = Resources.scriptletSource) {
    this.readFolderAsync = readFolderAsync;
    this.source = source;
  }

  public async readAsync(): Promise<StoredFilters | null> {
    const folder: string = await this.locateAsync();
    const key: string = this.formatKey();
    for (const name of (await FilterStore.listAsync(folder)).filter(t => t === Resources.formatFilterFile(FilterStore.timeOf(t), key, FilterStore.isWhole(t))))
      try {
        return new StoredFilters(AdBlockEngine.read(await readFile(path.join(folder, name))), FilterStore.timeOf(name), FilterStore.isWhole(name));
      }
      catch {
        continue;
      }
    return null;
  }

  public async writeAsync(bytes: Uint8Array, updatedAt: number, isWhole: boolean = true): Promise<StoredFilters> {
    const stored: StoredFilters = new StoredFilters(AdBlockEngine.read(bytes), updatedAt, isWhole);
    const folder: string = await this.locateAsync();
    const older: readonly string[] = await FilterStore.listAsync(folder);
    const name: string = Resources.formatFilterFile(updatedAt, this.formatKey(), isWhole);
    const partial: string = path.join(folder, Resources.partialFilterFile);
    await writeFile(partial, bytes);
    await rename(partial, path.join(folder, name));
    await Promise.all(older.filter(t => t !== name).map(t => rm(path.join(folder, t), { force: true })));
    return stored;
  }

  private formatKey(): string {
    const parts: string = JSON.stringify([Resources.filterPolicyVersion, this.source.sha256, this.source.readIndex()]);
    return createHash(Resources.scriptletHash).update(parts).digest("hex");
  }

  private async locateAsync(): Promise<string> {
    const folder: string = path.join(await this.readFolderAsync(), Resources.filterFolder);
    await mkdir(folder, { recursive: true });
    return folder;
  }

  private static async listAsync(folder: string): Promise<readonly string[]> {
    return (await readdir(folder)).filter(t => Resources.filterFilePattern.test(t)).sort((a, b) => FilterStore.timeOf(b) - FilterStore.timeOf(a));
  }

  private static isWhole(name: string): boolean {
    return !name.endsWith(Resources.partialFiltersEnding);
  }

  private static timeOf(name: string): number {
    return Number.parseInt(name.slice(Resources.filterFilePrefix.length), 10);
  }
}
