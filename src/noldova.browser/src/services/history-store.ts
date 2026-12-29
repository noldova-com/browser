/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type HistoryRequest, HistoryListing, HistoryVisit, SiteFit, SiteIcon } from "@noldova/browser.protocol";
import type { MigratedDatabase } from "@noldova/desktop.runtime";

import { KeptRemoval } from "../models/kept-removal.ts";
import type { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";
import { TabGroupStore } from "./tab-group-store.ts";

type Row = Record<string, unknown>;

// The history's entries, the icons and zooms of their sites, the sites the person cleared, which the address field no longer completes, and what Noldova Desktop
// still has to take out of what it keeps of the open tabs, and the groups of tabs the person closed, which lose what the entries do. Each removal by the person notes the last in the same transaction, so neither goes without the other.
export class HistoryStore {
  private readonly database: MigratedDatabase;
  public readonly groups: TabGroupStore;

  public constructor(database: MigratedDatabase, groups: TabGroupStore = new TabGroupStore(database)) {
    this.database = database;
    this.groups = groups;
  }

  public changeGroups<T>(change: (groups: TabGroupStore) => T & ([T] extends [PromiseLike<unknown>] ? never : unknown)): T {
    return this.database.transaction<T>(() => change(this.groups));
  }

  // The same page on the same day only gets the new time. An entry that the person added once is theirs, whatever page adds it again.
  public add(visit: Visit, isByPage: boolean = false): void {
    this.database.run(Resources.addVisitStatement, visit.day, visit.host, visit.url, visit.url.toLowerCase(), visit.visitedAt, Number(isByPage));
  }

  // An entry that a page added goes on to another address, in place of a new one. The person's own stays, and nothing comes back that they removed.
  // Returns whether any entry changed.
  public move(from: Visit, to: Visit): boolean {
    return this.database.transaction(() => {
      if (!this.change(Resources.visitAgainStatement, to.visitedAt, to.day, to.url))
        return this.change(Resources.moveVisitStatement, to.day, to.host, to.url, to.url.toLowerCase(), to.visitedAt, from.day, from.url);
      if (from.day !== to.day || from.url !== to.url)
        this.database.run(Resources.removePageVisitStatement, from.day, from.url);
      return true;
    });
  }

  // Returns whether the entry is there and had another title.
  public name(visit: Visit, title: string): boolean {
    return this.change(Resources.nameVisitStatement, title, `${title}\n${visit.url}`.toLowerCase(), visit.day, visit.url, title);
  }

  // Returns whether the site has an entry and had another icon.
  public writeIcon(host: string, image: string): boolean {
    return this.change(Resources.writeIconStatement, host, image);
  }

  public list(request: HistoryRequest): HistoryListing {
    const { before } = request;
    const found: readonly Row[] = this.find(HistoryStore.wordsOf(request.text), before, Resources.shownVisits + 1);
    const shown: readonly Row[] = found.slice(0, Resources.shownVisits);
    return new HistoryListing(shown.map(t => HistoryStore.visitOf(t)), this.iconsOf(shown.map(t => String(t[Resources.hostColumn]))), found.length > shown.length);
  }

  // The best fits among the latest pages that hold the text, each address once, and pages of one site with the same title once, as the latest of them.
  public suggest(typed: string): HistoryListing {
    const text: string = typed.trim().toLowerCase();
    if (String.isNullOrEmpty(text))
      return new HistoryListing([], [], false);
    const latest: Map<string, HistoryVisit> = new Map<string, HistoryVisit>();
    for (const row of this.find([text], null, Resources.consideredVisits)) {
      const visit: HistoryVisit = HistoryStore.visitOf(row);
      if (!latest.has(visit.url))
        latest.set(visit.url, visit);
    }
    const ranks: Map<HistoryVisit, number> = new Map<HistoryVisit, number>();
    const pages: Set<string> = new Set<string>();
    for (const visit of latest.values()) {
      const rank: number | null = SiteFit.rankOf(text, visit.url, visit.title);
      const page: string = String.isNullOrEmpty(visit.title) ? visit.url : Resources.formatTitledPage(new URL(visit.url).host, visit.title);
      if (Object.isNull(rank) || pages.has(page))
        continue;
      pages.add(page);
      ranks.set(visit, rank);
    }
    const best: readonly HistoryVisit[] = [...ranks].sort((a, b) => a[1] - b[1]).slice(0, Resources.suggestedVisits).map(t => t[0]);
    return new HistoryListing(best, this.iconsOf(best.map(t => new URL(t.url).host)), ranks.size > best.length);
  }

  // Null when the visit is gone already.
  public readUrl(id: number): string | null {
    const url: unknown = this.database.read(Resources.readVisitUrlStatement, id)?.[Resources.urlColumn];
    return Object.isString(url) ? url : null;
  }

  public remove(id: number): void {
    this.database.transaction(() => {
      const url: string | null = this.readUrl(id);
      if (!Object.isNull(url))
        this.groups.removePage(url);
      this.database.run(Resources.noteKeptPageStatement, id);
      this.removeVisits(Resources.removeVisitStatement, id);
      this.database.run(Resources.noteRemovalStatement);
    });
  }

  // A site the address field doesn't complete gets no mark, which would only keep the name of what the person removed.
  public removeSite(host: string, isCompleted: boolean): void {
    this.database.transaction(() => {
      this.groups.removeSite(host);
      this.database.run(Resources.noteKeptSiteStatement, host);
      this.removeVisits(Resources.removeSiteStatement, host);
      this.database.run(Resources.noteRemovalStatement);
      if (isCompleted)
        this.database.run(Resources.addClearedHostStatement, host);
    });
  }

  // The hosts are those the address field completes now.
  public clear(hosts: readonly string[]): void {
    this.database.transaction(() => {
      this.noteAllKept();
      this.groups.clear(null);
      this.database.run(Resources.removeVisitsStatement);
      this.database.run(Resources.noteRemovalStatement);
      this.database.run(Resources.removeUnusedIconsStatement);
      this.database.run(Resources.removeZoomsStatement, Resources.linkProfile);
      this.database.run(Resources.removeClearedHostsStatement);
      for (const host of hosts)
        this.database.run(Resources.addClearedHostStatement, host);
    });
  }

  // The hosts are those the address field completes now. It goes on with the ones that keep an entry from before. A zoom the person gave since
  // then goes too when its site has no entry, as one given to a page that was open while they cleared the history before. What is kept of the open tabs has
  // no time, so all of it goes.
  public clearSince(since: number, hosts: readonly string[]): void {
    this.database.transaction(() => {
      this.noteAllKept();
      this.groups.clear(since);
      const removed: ReadonlySet<string> = this.removeVisits(Resources.removeVisitsSinceStatement, since);
      this.database.run(Resources.removeUnvisitedZoomsSinceStatement, Resources.linkProfile, since);
      this.database.run(Resources.noteRemovalStatement);
      for (const host of [...removed].filter(t => hosts.includes(t) && Object.isUndefined(this.database.read(Resources.readSiteVisitStatement, t))))
        this.database.run(Resources.addClearedHostStatement, host);
    });
  }

  // Returns whether any entry was too old or one too many, or the zoom of a site without an entry too old.
  public clean(now: number): boolean {
    return this.database.transaction(() => {
      const since: number = now - Resources.keptHistoryMilliseconds;
      this.groups.clean(since);
      const removed: readonly ReadonlySet<string>[] = [this.removeVisits(Resources.removeOldVisitsStatement, since),
        this.removeVisits(Resources.removeExcessVisitsStatement, Resources.maximumVisits)];
      const isZoomOld: boolean = this.change(Resources.removeOldUnvisitedZoomsStatement, Resources.linkProfile, since);
      const isChanged: boolean = isZoomOld || removed.some(t => t.size > 0);
      if (isChanged)
        this.database.run(Resources.noteRemovalStatement);
      return isChanged;
    });
  }

  // Whether the file may still hold something that was removed.
  public hasRemoval(): boolean {
    return !Object.isUndefined(this.database.read(Resources.readRemovalStatement));
  }

  public readZooms(profileKey: string): ReadonlyMap<string, number> {
    return new Map<string, number>(this.database.readAll(Resources.readZoomsStatement, profileKey).map(t => [String(t[Resources.hostColumn]), Number(t[Resources.zoomColumn])]));
  }

  // The sites zoomed last stay when there are too many. Returns whether one went.
  public writeZoom(profileKey: string, host: string, zoom: number, now: number): boolean {
    return this.removeZooms(() => {
      this.database.run(Resources.writeZoomStatement, profileKey, host, zoom, now);
      return this.change(Resources.removeExcessZoomsStatement, profileKey, Resources.maximumSiteZooms);
    });
  }

  // Returns whether the site had a zoom.
  public removeZoom(profileKey: string, host: string): boolean {
    return this.removeZooms(() => this.change(Resources.removeZoomStatement, profileKey, host));
  }

  // Returns whether the workspace had one.
  public clearZooms(profileKey: string): boolean {
    return this.removeZooms(() => this.change(Resources.removeZoomsStatement, profileKey));
  }

  public noteRemoval(): void {
    this.database.run(Resources.noteRemovalStatement);
  }

  public forgetRemoval(): void {
    this.database.run(Resources.forgetRemovalStatement);
  }

  public noteAllKept(): void {
    this.database.run(Resources.noteAllKeptStatement);
  }

  // The latest one last.
  public readKeptRemovals(): readonly KeptRemoval[] {
    return this.database.readAll(Resources.readKeptRemovalsStatement).map(t => new KeptRemoval(Number(t[Resources.idColumn]), HistoryStore.textOf(t[Resources.hostColumn]),
      HistoryStore.textOf(t[Resources.urlColumn])));
  }

  // The notes name what was removed, so the file loses them as it does the entries.
  public forgetKeptRemovals(last: number): void {
    this.database.transaction(() => {
      this.database.run(Resources.forgetKeptRemovalsStatement, last);
      this.database.run(Resources.noteRemovalStatement);
    });
  }

  // The sites of the person's own entries, so none that only a page went on to or opened. An entry counts more the newer it is, and the most counted site is first.
  public readVisitedHosts(now: number): readonly string[] {
    return this.database.readAll(Resources.readVisitedHostsStatement, now - Resources.lateVisitMilliseconds, now - Resources.recentVisitMilliseconds).map(t => String(t[Resources.hostColumn]));
  }

  public readClearedHosts(): readonly string[] {
    return this.database.readAll(Resources.readClearedHostsStatement).map(t => String(t[Resources.hostColumn]));
  }

  public completeAgain(host: string): void {
    this.database.run(Resources.removeClearedHostStatement, host);
  }

  private iconsOf(hosts: readonly string[]): readonly SiteIcon[] {
    return [...new Set<string>(hosts)].flatMap(t => {
      const image: unknown = this.database.read(Resources.readIconStatement, t)?.[Resources.imageColumn];
      return Object.isString(image) ? [new SiteIcon(t, image)] : [];
    });
  }

  private find(words: readonly string[], before: HistoryVisit | null, limit: number): readonly Row[] {
    const conditions: readonly string[] = [...Object.isNull(before) ? [] : [Resources.visitPlaceCondition], ...words.map(() => Resources.visitWordCondition)];
    const place: readonly number[] = Object.isNull(before) ? [] : [before.visitedAt, before.id];
    return this.database.readAll(Resources.formatVisitsQuery(conditions), ...place, ...words, limit);
  }

  private removeZooms(remove: () => boolean): boolean {
    return this.database.transaction(() => {
      const isChanged: boolean = remove();
      if (isChanged)
        this.database.run(Resources.noteRemovalStatement);
      return isChanged;
    });
  }

  // Returns the sites the removed entries were of. The icon and the zoom of a site go with its last entry. A zoom the person gave a site that
  // had none before stays, as one of a page that was open while they cleared the history.
  private removeVisits(statement: string, value: string | number): ReadonlySet<string> {
    const removed: ReadonlySet<string> = new Set<string>(this.database.readAll(statement, value).map(t => String(t[Resources.hostColumn])));
    this.database.run(Resources.removeUnusedIconsStatement);
    const names: ReadonlySet<string> = new Set<string>([...removed].map(t => t.replace(Resources.portPattern, "")));
    for (const host of this.readZooms(Resources.linkProfile).keys())
      if (names.has(host))
        this.database.run(Resources.removeUnvisitedZoomStatement, Resources.linkProfile, host);
    return removed;
  }

  private change(statement: string, ...values: readonly (string | number)[]): boolean {
    return Number(this.database.run(statement, ...values).changes) > 0;
  }

  private static wordsOf(text: string): readonly string[] {
    return text.toLowerCase().split(Resources.wordGapPattern).filter(t => !String.isNullOrEmpty(t)).slice(0, Resources.maximumSearchWords);
  }

  private static textOf(value: unknown): string | null {
    return Object.isString(value) ? value : null;
  }

  private static visitOf(row: Row): HistoryVisit {
    return new HistoryVisit(Number(row[Resources.idColumn]), String(row[Resources.urlColumn]), String(row[Resources.titleColumn]), Number(row[Resources.visitedAtColumn]));
  }
}
