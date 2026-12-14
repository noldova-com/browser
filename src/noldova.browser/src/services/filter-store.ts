/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { StoredFilters } from "../models/stored-filters.ts";
import { Resources } from "../resources.ts";
import { AdBlockEngine } from "./ad-block-engine.ts";

// Each update is a file of its own, named by its time and put in place whole, so a stopped write never takes the last good one's place.
export class FilterStore {
  private readonly readFolderAsync: () => Promise<string>;

  public constructor(readFolderAsync: () => Promise<string>) {
    this.readFolderAsync = readFolderAsync;
  }

  public async readAsync(): Promise<StoredFilters | null> {
    const folder: string = await this.locateAsync();
    for (const name of await FilterStore.listAsync(folder))
      try {
        return new StoredFilters(AdBlockEngine.read(await readFile(path.join(folder, name))), FilterStore.timeOf(name));
      }
      catch {
        continue;
      }
    return null;
  }

  public async writeAsync(bytes: Uint8Array, updatedAt: number): Promise<StoredFilters> {
    const stored: StoredFilters = new StoredFilters(AdBlockEngine.read(bytes), updatedAt);
    const folder: string = await this.locateAsync();
    const older: readonly string[] = await FilterStore.listAsync(folder);
    const name: string = Resources.formatFilterFile(updatedAt);
    const partial: string = path.join(folder, Resources.partialFilterFile);
    await writeFile(partial, bytes);
    await rename(partial, path.join(folder, name));
    await Promise.all(older.filter(t => t !== name).map(t => rm(path.join(folder, t), { force: true })));
    return stored;
  }

  private async locateAsync(): Promise<string> {
    const folder: string = path.join(await this.readFolderAsync(), Resources.filterFolder);
    await mkdir(folder, { recursive: true });
    return folder;
  }

  private static async listAsync(folder: string): Promise<readonly string[]> {
    return (await readdir(folder)).filter(t => Resources.filterFilePattern.test(t)).sort((a, b) => FilterStore.timeOf(b) - FilterStore.timeOf(a));
  }

  private static timeOf(name: string): number {
    return Number.parseInt(name.slice(Resources.filterFilePrefix.length), 10);
  }
}
