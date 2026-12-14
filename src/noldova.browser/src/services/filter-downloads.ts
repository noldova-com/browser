/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FilterDownloadException } from "../exceptions/filter-download.exception.ts";
import { FilterDownloaded } from "../models/filter-downloaded.ts";
import type { FilterSource } from "../models/filter-source.ts";
import { FilterText } from "../models/filter-text.ts";
import { FilterTexts } from "../models/filter-texts.ts";
import { Resources } from "../resources.ts";
import { Download } from "./download.ts";
import type { KeptFilterTexts } from "./kept-filter-texts.ts";
import type { ScriptletArchive } from "./scriptlet-archive.ts";

export class FilterDownloads {
  public readonly lists: readonly FilterSource[];
  private readonly scriptlets: ScriptletArchive;
  private readonly kept: KeptFilterTexts;

  public constructor(lists: readonly FilterSource[], scriptlets: ScriptletArchive, kept: KeptFilterTexts) {
    this.lists = lists;
    this.scriptlets = scriptlets;
    this.kept = kept;
  }

  // A list that can't be downloaded keeps its last good text, or is left out when it has none, so one host never holds the others back.
  public async readAsync(signal: AbortSignal): Promise<FilterDownloaded> {
    const [scriptlets, ...downloads] = await Promise.all([this.scriptlets.readAsync(signal), ...this.lists.map(t => FilterDownloads.downloadAsync(t, signal))]);
    const failures: readonly unknown[] = downloads.filter(t => !Object.isString(t));
    if (failures.length === downloads.length)
      throw failures[0];
    const texts: readonly (FilterText | null)[] = await Promise.all(this.lists.map((t, at) => this.settleAsync(t, downloads[at])));
    return new FilterDownloaded(new FilterTexts(texts.filter(t => !Object.isNull(t)), scriptlets), failures.map(String));
  }

  private async settleAsync(source: FilterSource, downloaded: unknown): Promise<FilterText | null> {
    if (Object.isString(downloaded))
      await this.kept.writeAsync(source.url, downloaded);
    const text: string | null = Object.isString(downloaded) ? downloaded : await this.kept.readAsync(source.url);
    return Object.isNull(text) ? null : new FilterText(text, source.isTrusted);
  }

  // Gives the list's text, or what kept it from being downloaded.
  private static async downloadAsync(source: FilterSource, signal: AbortSignal): Promise<unknown> {
    try {
      const text: string = new TextDecoder().decode(await Download.readAsync(source.url, "error", Resources.filterDownloadMilliseconds, signal));
      return Resources.filterListPattern.test(text) ? text : new FilterDownloadException(source.url, Resources.notFilterList);
    }
    catch (error: unknown) {
      signal.throwIfAborted();
      return error instanceof FilterDownloadException ? error : new FilterDownloadException(source.url, String(error));
    }
  }
}
