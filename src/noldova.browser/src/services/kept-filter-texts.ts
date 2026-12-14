/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import { Resources } from "../resources.ts";

// Each list's last good text, by its address, for the updates its host can't be reached in.
export class KeptFilterTexts {
  private readonly readFolderAsync: () => Promise<string>;

  public constructor(readFolderAsync: () => Promise<string>) {
    this.readFolderAsync = readFolderAsync;
  }

  // Only a text that was never kept is missing. One that can't be read now is an error, so no update goes on without its list.
  public async readAsync(url: string): Promise<string | null> {
    try {
      return await readFile(await this.locateAsync(url), "utf8");
    }
    catch (error: unknown) {
      if (error instanceof Error && "code" in error && error.code === Resources.missingFileCode)
        return null;
      throw error;
    }
  }

  public async writeAsync(url: string, text: string): Promise<void> {
    const file: string = await this.locateAsync(url);
    const partial: string = `${file}${Resources.partialListSuffix}`;
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(partial, text);
    await rename(partial, file);
  }

  private async locateAsync(url: string): Promise<string> {
    return path.join(await this.readFolderAsync(), Resources.filterFolder, Resources.formatListFile(createHash(Resources.scriptletHash).update(url).digest("hex")));
  }
}
