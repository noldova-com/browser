/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { BrowserMethods, HistoryRequest, LocalSites, SearchEngine, SiteFit, SuggestibleText, SuggestionRequest } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";
import type { CompletionChoice } from "@noldova/ui.components.angular";

import { Resources } from "../../resources.ts";
import { EntryKind } from "../enums/entry-kind.ts";
import { EntryRowKind } from "../enums/entry-row-kind.ts";
import type { ISiteSource } from "../interfaces/i-site-source.ts";
import type { EntryReading } from "../models/entry-reading.ts";
import { EntryRow } from "../models/entry-row.ts";
import type { FieldEdit } from "../models/field-edit.ts";
import { SiteCompletion } from "../models/site-completion.ts";
import { SuggestedSite } from "../models/suggested-site.ts";
import { AddressReader } from "./address-reader.ts";
import type { CompletableSites } from "./completable-sites.ts";
import { EntryReader } from "./entry-reader.ts";
import { PageAnswers } from "./page-answers.ts";
import { TypingRecord } from "./typing-record.ts";

// The rows under one tab's address field for what the person types there, and the address it completes.
export class EntrySuggester {
  private readonly context: IWindowPartContext;
  private readonly sources: readonly ISiteSource[];
  private readonly searchesBeside: () => boolean;
  private readonly completable: CompletableSites;
  private readonly record: TypingRecord = new TypingRecord();
  private readonly own: WritableSignal<readonly EntryRow[]> = signal([]);
  // The open tabs and the bookmarks that fit.
  private readonly known: WritableSignal<readonly SuggestedSite[]> = signal([]);
  private readonly visits: WritableSignal<readonly SuggestedSite[]> = signal([]);
  private readonly phrases: WritableSignal<readonly string[]> = signal([]);
  private readonly current: WritableSignal<number> = signal(-1);
  private typed: string = "";
  private completed: SiteCompletion | null = null;
  // The completion the person took, until they edit the text, which can leave out the `www.` of the address it opens.
  private accepted: SiteCompletion | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  private visitTimer: ReturnType<typeof setTimeout> | undefined = undefined;
  private serial: number = 0;
  // Whether the person chose among the rows since their last edit.
  private isChosen: boolean = false;
  // Every row the list had since the person's last edit, by what the list shows of it.
  private readonly given: Map<CompletionChoice, EntryRow> = new Map<CompletionChoice, EntryRow>();
  // How often the history's icons were cleared, so an answer from before brings none back.
  private clearings: number = 0;

  public readonly rows: Signal<readonly EntryRow[]> = computed(() => {
    const own: readonly EntryRow[] = [...this.own().map(t => t.withImage(this.imageOf(this.addressOf(t)))),
      ...this.sites().map(t => EntryRow.site(t).withImage(t.image ?? this.imageOf(t.url)))];
    const rows: readonly EntryRow[] = own.length === 0 ? [] : [...own, ...this.phraseRows()];
    for (const row of rows)
      this.given.set(row.choice, row);
    return rows;
  });
  public readonly active: Signal<number> = this.current.asReadonly();

  public constructor(context: IWindowPartContext, sources: readonly ISiteSource[], searchesBeside: () => boolean, completable: CompletableSites) {
    this.context = context;
    this.sources = sources;
    this.searchesBeside = searchesBeside;
    this.completable = completable;
  }

  // The typed beginning followed by the rest of the address it completes, or null while it completes none.
  public get completion(): string | null {
    return this.completed?.text ?? null;
  }

  public get text(): string {
    return this.typed;
  }

  // The address that the field's text opens while no list shows it: the one of the completion the person took, or the text itself.
  public destinationOf(text: string): string {
    return this.accepted?.text === text ? this.accepted.address : text;
  }

  // The row the person pressed, also when an answer changed the rows before the list was drawn again. Null once they typed on, which replaced it.
  public rowOf(choice: CompletionChoice): EntryRow | null {
    return this.given.get(choice) ?? null;
  }

  // The person starts editing the field, which holds the page's address or what they left there.
  public begin(): void {
    this.completable.read();
  }

  // An input method's unfinished text is no text yet, so the list waits for its end.
  public type(edit: FieldEdit): void {
    this.record.note(edit, Object.isNull(this.completed) ? null : this.typed);
    this.typed = edit.value;
    this.accepted = null;
    if (edit.isComposing)
      this.close();
    else
      this.suggest(edit.isTyping && edit.isAtEnd);
  }

  public endComposition(isAtEnd: boolean): void {
    this.suggest(isAtEnd);
  }

  // The person takes the completed address, which they didn't type, so none of it goes to the engine.
  public accept(): void {
    this.typed = this.completion ?? this.typed;
    this.accepted = this.completed;
    this.record.forget();
    this.suggest(false);
  }

  // Once the person chooses among the rows, no answer still to come changes them, until they type again.
  public move(step: number): void {
    const count: number = this.rows().length;
    if (count === 0)
      return;
    this.stopAsking();
    this.isChosen = true;
    this.current.update(t => t < 0 && step < 0 ? count - 1 : (t + step + count) % count);
  }

  // The window knows an open tab only now, as at a start, when each tab's page is read on its own.
  public findAgain(): void {
    if (this.own().length > 0 && !this.isChosen)
      this.known.set(this.findKnown());
  }

  // The rows stay as they are, also the chosen one, and only those of the cleared tabs lose their icons. A bookmark keeps its own.
  public clearImages(isCleared: (instance: string) => boolean, isHistory: boolean): void {
    this.known.update(t => t.map(u => !Object.isNull(u.instance) && isCleared(u.instance) ? u.withImage(null) : u));
    if (!isHistory)
      return;
    this.clearings++;
    this.visits.update(t => t.map(u => u.withImage(null)));
  }

  // The field holds something else now, such as the page's address or what the person chose from the list, which isn't theirs to send.
  public leave(): void {
    this.accepted = null;
    this.record.forget();
    this.close();
  }

  public close(): void {
    this.stopAsking();
    this.given.clear();
    this.completed = null;
    this.own.set([]);
    this.known.set([]);
    this.visits.set([]);
    this.phrases.set([]);
    this.current.set(-1);
  }

  private stopAsking(): void {
    this.serial++;
    clearTimeout(this.timer);
    clearTimeout(this.visitTimer);
  }

  private get localOrigins(): readonly string[] {
    return LocalSites.read(String(this.context.readSetting(Resources.localSitesSetting))).origins;
  }

  private get engine(): string {
    const engine: string = String(this.context.readSetting(Resources.searchEngineSetting));
    return engine === SearchEngine.Brave ? Resources.braveTitle : engine;
  }

  private phraseRows(): readonly EntryRow[] {
    const engine: string = this.engine;
    const opensTab: boolean = this.searchesBeside();
    return this.phrases().map(t => EntryRow.phrase(t, engine, opensTab));
  }

  private findKnown(): readonly SuggestedSite[] {
    const words: string = this.typed.trim();
    return String.isNullOrEmpty(words) ? [] : EntrySuggester.order(this.sources.flatMap(t => t.find(words)));
  }

  private suggest(canComplete: boolean): void {
    const completed: SiteCompletion | null = canComplete ? this.complete() : null;
    const typed: EntryReading = EntryReader.read(this.typed, this.localOrigins);
    const site: SiteCompletion | null = completed ?? this.accepted;
    const entered: EntryReading = Object.isNull(site) ? typed : EntryReader.read(site.text, this.localOrigins);
    this.completed = completed;
    this.given.clear();
    this.own.set([
      ...entered.kind === EntryKind.Address ? [Object.isNull(completed) ? EntryRow.address(entered.text, site?.address) : EntryRow.completion(this.typed, completed)] : [],
      ...typed.canSearch ? [EntryRow.search(typed.text, this.engine, this.searchesBeside())] : []
    ]);
    this.known.set(this.findKnown());
    this.isChosen = false;
    this.current.set(entered.kind === EntryKind.Refused ? -1 : 0);
    this.askLater();
    this.findVisitsLater(this.typed.trim());
  }

  // An address stands once, as the first given, and for equal ranks the first given come first. A page of the history stands neither beside another
  // one of the history with its host and title, as a search's pages have, nor beside the address that the first row opens. An open tab or a
  // bookmark hides one only with the same address, since the person can't reach the other page from the list otherwise.
  private static order(sites: readonly SuggestedSite[], entered: string | null = null): readonly SuggestedSite[] {
    const found: Map<string, SuggestedSite> = new Map<string, SuggestedSite>();
    const pages: Set<string> = new Set<string>();
    const names: Set<string> = new Set<string>();
    for (const site of sites) {
      const { url, title, page, isVisit }: SuggestedSite = site;
      const name: string = Resources.formatSite(url, title);
      if (found.has(url.href) || (isVisit && (pages.has(page) || names.has(name) || url.href === entered)))
        continue;
      found.set(url.href, site);
      pages.add(page);
      if (isVisit)
        names.add(name);
    }
    return [...found.values()].toSorted((a, b) => a.rank - b.rank);
  }

  // A page that is open and in the history stands as its open tab, and one that is kept as its bookmark.
  private sites(): readonly SuggestedSite[] {
    const [first]: readonly EntryRow[] = this.own();
    return EntrySuggester.order([...this.known(), ...this.visits()], Object.isUndefined(first) ? null : this.addressOf(first)?.href).slice(0, Resources.maximumSites);
  }

  // The address the row opens, or null for a search's.
  private addressOf(row: EntryRow): URL | null {
    return row.kind === EntryRowKind.Address ? URL.parse(AddressReader.read(row.value, this.localOrigins).address) : null;
  }

  // The icon that a page of the same site has here already, so no request goes out for one.
  private imageOf(url: URL | null): string | null {
    const host: string | null = Object.isNull(url) ? null : SiteFit.withoutPrefix(url.host);
    return [...this.known(), ...this.visits()].find(t => !Object.isNull(t.image) && SiteFit.withoutPrefix(t.url.host) === host)?.image ?? null;
  }

  // The pages of the history still shown fit the text until the runtime part answers for it.
  private findVisitsLater(words: string): void {
    const serial: number = this.serial;
    this.visits.update(t => String.isNullOrEmpty(words) ? [] : t.map(u => SuggestedSite.match(words, u.url.href, u.title, null, false, u.image)).filter(u => !Object.isNull(u)));
    if (!String.isNullOrEmpty(words))
      this.visitTimer = setTimeout(() => void this.findVisitsAsync(words, serial), Resources.visitDelayMilliseconds);
  }

  private async findVisitsAsync(words: string, serial: number): Promise<void> {
    const clearings: number = this.clearings;
    try {
      const { visits, icons } = PageAnswers.readHistoryListing(await this.context.requestAsync(BrowserMethods.suggestVisits, new HistoryRequest(words, null).toJson()));
      const images: ReadonlyMap<string, string> = new Map<string, string>(icons.filter(t => clearings === this.clearings && Resources.pageImagePattern.test(t.image)).map(t => [t.host, t.image]));
      if (serial === this.serial)
        this.visits.set(visits.map(t => SuggestedSite.match(words, t.url, t.title, null, false, images.get(URL.parse(t.url)?.host ?? "") ?? null)).filter(t => !Object.isNull(t)));
    }
    catch (error) {
      this.context.log(Resources.formatVisitsNotRead(error));
    }
  }

  // The window's list, which the field has before the first letter, so it never changes on its own.
  // It holds only sites the person chose themself, so no page, and no agent, puts an address of its own under their Enter.
  private complete(): SiteCompletion | null {
    const local: readonly string[] = this.localOrigins;
    for (const host of this.completable.hosts) {
      const completion: SiteCompletion | null = SiteCompletion.match(this.typed, host);
      if (!Object.isNull(completion) && EntryReader.read(completion.text, local).kind === EntryKind.Address)
        return completion;
    }
    return null;
  }

  // The phrases still shown fit the text until the engine answers for it.
  private askLater(): void {
    this.stopAsking();
    const serial: number = this.serial;
    const text: string | null = this.record.isTyped && this.isAsking ? SuggestibleText.read(this.typed, this.localOrigins) : null;
    const start: string | undefined = text?.toLowerCase();
    this.phrases.update(t => Object.isUndefined(start) ? [] : t.filter(u => u.toLowerCase().startsWith(start) && u.toLowerCase() !== start));
    if (!Object.isNull(text))
      this.timer = setTimeout(() => void this.askAsync(text, serial), Resources.suggestionDelayMilliseconds);
  }

  private get isAsking(): boolean {
    return this.context.readSetting(Resources.searchSuggestionsSetting) === true;
  }

  private async askAsync(text: string, serial: number): Promise<void> {
    if (!this.isAsking)
      return;
    try {
      const phrases: readonly string[] = PageAnswers.readPhrases(await this.context.requestAsync(BrowserMethods.suggest, new SuggestionRequest(text).toJson())).phrases;
      if (serial === this.serial && this.isAsking)
        this.phrases.set(phrases.filter(t => t.toLowerCase() !== text.toLowerCase()));
    }
    catch (error) {
      this.context.log(Resources.formatPhrasesNotRead(error));
    }
  }
}
