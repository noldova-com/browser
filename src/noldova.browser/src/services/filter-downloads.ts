/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FilterDownloadException } from "../exceptions/filter-download.exception.ts";
import type { FilterSource } from "../models/filter-source.ts";
import { FilterTexts } from "../models/filter-texts.ts";
import { Resources } from "../resources.ts";
import { Download } from "./download.ts";
import type { ScriptletArchive } from "./scriptlet-archive.ts";

export class FilterDownloads {
  public readonly lists: readonly FilterSource[];
  private readonly scriptlets: ScriptletArchive;

  public constructor(lists: readonly FilterSource[], scriptlets: ScriptletArchive) {
    this.lists = lists;
    this.scriptlets = scriptlets;
  }

  public async readAsync(signal: AbortSignal): Promise<FilterTexts> {
    const [scriptlets, ...lists] = await Promise.all([this.scriptlets.readAsync(signal), ...this.lists.map(t => FilterDownloads.readListAsync(t, signal))]);
    return new FilterTexts(lists, scriptlets);
  }

  // Some scriptlets write what their rule says into a page, so uBlock Origin takes them only from its own lists, and so does this.
  private static async readListAsync(source: FilterSource, signal: AbortSignal): Promise<string> {
    const text: string = new TextDecoder().decode(await Download.readAsync(source.url, "error", Resources.filterDownloadMilliseconds, signal));
    if (!Resources.filterListPattern.test(text))
      throw new FilterDownloadException(source.url, Resources.notFilterList);
    return source.isTrusted ? text : text.replace(Resources.trustedRulePattern, "");
  }
}
