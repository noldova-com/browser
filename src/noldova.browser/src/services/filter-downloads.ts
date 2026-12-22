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
  // Nor does the scriptlets' archive, which is asked for only when none is kept, and only until `wanting` aborts, as when the person turns them off.
  public async readAsync(signal: AbortSignal, wanting: AbortSignal): Promise<FilterDownloaded> {
    let scriptletFailure: string | null = null;
    const readingScriptlets: Promise<string> = this.readScriptletsAsync(signal, wanting).catch((error: unknown) => {
      signal.throwIfAborted();
      scriptletFailure = wanting.aborted ? null : String(error);
      return Resources.noScriptlets;
    });
    const [scriptlets, ...downloads] = await Promise.all([readingScriptlets, ...this.lists.map(t => FilterDownloads.downloadAsync(t, signal))]);
    const failures: readonly string[] = downloads.filter(t => !Object.isString(t)).map(String);
    if (failures.length === downloads.length)
      throw new AggregateError(failures, failures.join(" "));
    const texts: readonly (FilterText | null)[] = await Promise.all(this.lists.map((t, at) => this.settleAsync(t, downloads[at])));
    const downloaded: ReadonlyMap<string, string> = new Map<string, string>(this.lists.flatMap((t, at) => Object.isString(downloads[at]) ? [[t.url, downloads[at]]] : []));
    return new FilterDownloaded(new FilterTexts(texts.filter(t => !Object.isNull(t)), scriptlets), downloaded, failures, scriptletFailure);
  }

  // Called once an engine was built from the texts, so one that can't be built from never takes a good one's place.
  public async keepAsync({ downloaded }: FilterDownloaded): Promise<void> {
    await Promise.all([...downloaded].map(([url, text]) => this.kept.writeAsync(url, text)));
  }

  private async readScriptletsAsync(signal: AbortSignal, wanting: AbortSignal): Promise<string> {
    return wanting.aborted ? await this.scriptlets.readKeptAsync() ?? Resources.noScriptlets : this.scriptlets.readAsync(AbortSignal.any([signal, wanting]));
  }

  private async settleAsync(source: FilterSource, downloaded: unknown): Promise<FilterText | null> {
    const text: string | null = Object.isString(downloaded) ? downloaded : await this.kept.readAsync(source.url);
    return Object.isNull(text) ? null : new FilterText(text, source.isTrusted, source.isSupplement);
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
