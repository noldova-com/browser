/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SuggestibleText } from "@noldova/browser.protocol";
import type { IModuleLog, IModuleSettings } from "@noldova/desktop.runtime";

import { SuggestionsUnreadException } from "../exceptions/suggestions-unread.exception.ts";
import type { SearchSite } from "../models/search-site.ts";
import { Resources } from "../resources.ts";
import { PhraseReader } from "./phrase.reader.ts";
import { SuggestionDownload } from "./suggestion-download.ts";

// The address field's searches: the chosen engine, and what it suggests for the text the person types.
export class AddressSearches implements Disposable {
  private readonly settings: IModuleSettings;
  private readonly sites: readonly SearchSite[];
  private readonly localOrigins: () => readonly string[];
  private readonly log: IModuleLog;
  private readonly pauses: Map<SearchSite, number> = new Map<SearchSite, number>();
  private readonly stops: readonly (() => void)[];
  private running: AbortController = new AbortController();

  public constructor(settings: IModuleSettings, sites: readonly SearchSite[], localOrigins: () => readonly string[], log: IModuleLog) {
    this.settings = settings;
    this.sites = sites;
    this.localOrigins = localOrigins;
    this.log = log;
    this.stops = [Resources.searchEngineSetting, Resources.searchSuggestionsSetting].map(t => settings.onChanged(t, () => this.running.abort()));
  }

  public get site(): SearchSite {
    const engine: string = String(this.settings.read(Resources.searchEngineSetting));
    return this.sites.find(t => t.engine === engine) ?? this.sites[0]!;
  }

  public isEngine(url: string): boolean {
    return this.sites.some(t => t.holds(url));
  }

  // The newest text's phrases; a request still running for an older text ends. No failure says what was typed.
  public async suggestAsync(text: string): Promise<readonly string[]> {
    this.running.abort();
    const site: SearchSite = this.site;
    const typed: string | null = SuggestibleText.read(text, this.localOrigins());
    if (Object.isNull(typed) || this.settings.read(Resources.searchSuggestionsSetting) !== true || Date.now() < (this.pauses.get(site) ?? 0))
      return [];
    const running: AbortController = new AbortController();
    this.running = running;
    try {
      const phrases: readonly string[] = PhraseReader.read(await SuggestionDownload.readAsync(new URL(site.suggestFor(typed)), running.signal), typed);
      return running.signal.aborted ? [] : phrases;
    }
    catch (error: unknown) {
      if (running.signal.aborted)
        return [];
      const status: number | null = error instanceof SuggestionsUnreadException ? error.status : null;
      if (!Object.isNull(status) && (status === Resources.tooManyRequestsStatus || status >= Resources.serverErrorStatus))
        this.pauses.set(site, Date.now() + Resources.suggestionPauseMilliseconds);
      this.log.write(Resources.formatSuggestionsUnread(site.engine, status));
      return [];
    }
  }

  public [Symbol.dispose](): void {
    this.running.abort();
    for (const stop of this.stops)
      stop();
  }
}
