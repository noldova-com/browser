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
import { inflateRawSync } from "node:zlib";

import { FilterDownloadException } from "../exceptions/filter-download.exception.ts";
import type { ScriptletIndex } from "../models/scriptlet-index.ts";
import type { ScriptletSource } from "../models/scriptlet-source.ts";
import { Resources } from "../resources.ts";
import { Download } from "./download.ts";

// The scriptlets are code that runs in pages, so only the exact archive this version of the module names is taken, downloaded once and kept.
export class ScriptletArchive {
  private readonly source: ScriptletSource;
  private readonly readFolderAsync: () => Promise<string>;

  public constructor(source: ScriptletSource, readFolderAsync: () => Promise<string>) {
    this.source = source;
    this.readFolderAsync = readFolderAsync;
  }

  // Gives the scriptlets of the archive kept before, with no request, or null when none is kept.
  public async readKeptAsync(): Promise<string | null> {
    const kept: Uint8Array | null = await readFile(path.join(await this.readFolderAsync(), Resources.filterFolder, Resources.scriptletFile)).catch(() => null);
    return Object.isNull(kept) || !this.isNamed(kept) ? null : this.convert(kept);
  }

  public async readAsync(signal: AbortSignal): Promise<string> {
    const kept: string | null = await this.readKeptAsync();
    if (!Object.isNull(kept))
      return kept;
    signal.throwIfAborted();
    const bytes: Uint8Array = await this.downloadAsync(signal);
    const folder: string = path.join(await this.readFolderAsync(), Resources.filterFolder);
    await mkdir(folder, { recursive: true });
    const partial: string = path.join(folder, Resources.partialScriptletFile);
    await writeFile(partial, bytes);
    await rename(partial, path.join(folder, Resources.scriptletFile));
    return this.convert(bytes);
  }

  // The addresses hold the same file, so any of them serves, and the last one's failure is the one told.
  private async downloadAsync(signal: AbortSignal): Promise<Uint8Array> {
    let failure: unknown = null;
    for (const url of this.source.urls)
      try {
        const bytes: Uint8Array = await Download.readAsync(url, "follow", Resources.scriptletDownloadMilliseconds, signal);
        if (this.isNamed(bytes))
          return bytes;
        throw new FilterDownloadException(url, Resources.scriptletsDiffer);
      }
      catch (error: unknown) {
        signal.throwIfAborted();
        failure = error;
      }
    throw failure;
  }

  private isNamed(bytes: Uint8Array): boolean {
    return createHash(Resources.scriptletHash).update(bytes).digest("hex") === this.source.sha256;
  }

  // Cuts each scriptlet's text out where the index says it is, so nothing of the archive is run or parsed here.
  private convert(bytes: Uint8Array): string {
    const { files, scriptlets }: ScriptletIndex = this.source.readIndex();
    const texts: readonly string[] = files.map(t => new TextDecoder().decode(inflateRawSync(bytes.subarray(t.offset, t.offset + t.length))));
    return JSON.stringify({
      redirects: [],
      scriptlets: scriptlets.map(({ file, start, end, world, ...names }) => ({ ...names, executionWorld: world, body: String(texts[file]).slice(start, end) }))
    });
  }
}
