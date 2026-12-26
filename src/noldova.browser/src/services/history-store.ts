/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type HistoryRequest, HistoryListing, HistoryVisit, SiteFit, SiteIcon } from "@noldova/browser.protocol";
import type { MigratedDatabase } from "@noldova/desktop.runtime";

import type { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";

type Row = Record<string, unknown>;

// The history's entries, the icons and zooms of their sites, and the sites the person cleared, which the address field no longer completes.
export class HistoryStore {
  private readonly database: MigratedDatabase;

  public constructor(database: MigratedDatabase) {
    this.database = database;
  }

  // The same page on the same day only gets the new time. An entry that the person added once is theirs, whatever page adds it again.
  public add(visit: Visit, isByPage: boolean = false): void {
    this.database.run(Resources.addVisitStatement, visit.day, visit.host, visit.url, visit.url.toLowerCase(), visit.visitedAt, Number(isByPage));
  }

  // An entry that a page added goes on to another address, in place of a new one. The person's own stays, and nothing comes back that they removed.
  public move(from: Visit, to: Visit): void {
    this.database.transaction(() => {
      if (!this.change(Resources.visitAgainStatement, to.visitedAt, to.day, to.url))
        this.database.run(Resources.moveVisitStatement, to.day, to.host, to.url, to.url.toLowerCase(), to.visitedAt, from.day, from.url);
      else if (from.day !== to.day || from.url !== to.url)
        this.database.run(Resources.removePageVisitStatement, from.day, from.url);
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
    const icons: readonly SiteIcon[] = [...new Set<string>(shown.map(t => String(t[Resources.hostColumn])))].flatMap(t => {
      const image: unknown = this.database.read(Resources.readIconStatement, t)?.[Resources.imageColumn];
      return Object.isString(image) ? [new SiteIcon(t, image)] : [];
    });
    return new HistoryListing(shown.map(t => HistoryStore.visitOf(t)), icons, found.length > shown.length);
  }

  // The best fits among the latest pages that hold the text, each address once.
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
    for (const visit of latest.values()) {
      const rank: number | null = SiteFit.rankOf(text, visit.url, visit.title);
      if (!Object.isNull(rank))
        ranks.set(visit, rank);
    }
    const best: readonly HistoryVisit[] = [...ranks].sort((a, b) => a[1] - b[1]).slice(0, Resources.suggestedVisits).map(t => t[0]);
    return new HistoryListing(best, [], ranks.size > best.length);
  }

  // Null when the visit is gone already.
  public readUrl(id: number): string | null {
    const url: unknown = this.database.read(Resources.readVisitUrlStatement, id)?.[Resources.urlColumn];
    return Object.isString(url) ? url : null;
  }

  public remove(id: number): void {
    this.database.transaction(() => {
      this.database.run(Resources.removeVisitStatement, id);
      this.database.run(Resources.noteRemovalStatement);
      this.removeUnused();
    });
  }

  // A site the address field doesn't complete gets no mark, which would only keep the name of what the person removed.
  public removeSite(host: string, isCompleted: boolean): void {
    this.database.transaction(() => {
      this.database.run(Resources.removeSiteStatement, host);
      this.database.run(Resources.noteRemovalStatement);
      this.removeUnused();
      if (isCompleted)
        this.database.run(Resources.addClearedHostStatement, host);
    });
  }

  // The hosts are those the address field completes now.
  public clear(hosts: readonly string[]): void {
    this.database.transaction(() => {
      this.database.run(Resources.removeVisitsStatement);
      this.database.run(Resources.noteRemovalStatement);
      this.removeUnused();
      this.database.run(Resources.removeClearedHostsStatement);
      for (const host of hosts)
        this.database.run(Resources.addClearedHostStatement, host);
    });
  }

  // The hosts are those the address field completes now. It goes on with the ones that keep an entry from before.
  public clearSince(since: number, hosts: readonly string[]): void {
    this.database.transaction(() => {
      const visited: readonly string[] = this.database.readAll(Resources.readVisitedHostsSinceStatement, since).map(t => String(t[Resources.hostColumn]));
      this.database.run(Resources.removeVisitsSinceStatement, since);
      this.database.run(Resources.noteRemovalStatement);
      this.removeUnused();
      for (const host of visited.filter(t => hosts.includes(t) && Object.isUndefined(this.database.read(Resources.readSiteVisitStatement, t))))
        this.database.run(Resources.addClearedHostStatement, host);
    });
  }

  // Returns whether any entry was too old or one too many.
  public clean(now: number): boolean {
    return this.database.transaction(() => {
      const isOld: boolean = this.change(Resources.removeOldVisitsStatement, now - Resources.keptHistoryMilliseconds);
      const isExcess: boolean = this.change(Resources.removeExcessVisitsStatement, Resources.maximumVisits);
      if (isOld || isExcess)
        this.database.run(Resources.noteRemovalStatement);
      this.removeUnused();
      return isOld || isExcess;
    });
  }

  // Whether the file may still hold something that was removed.
  public hasRemoval(): boolean {
    return !Object.isUndefined(this.database.read(Resources.readRemovalStatement));
  }

  public readZooms(profileKey: string): ReadonlyMap<string, number> {
    return new Map<string, number>(this.database.readAll(Resources.readZoomsStatement, profileKey).map(t => [String(t[Resources.hostColumn]), Number(t[Resources.zoomColumn])]));
  }

  // The sites zoomed last stay when there are too many.
  public writeZoom(profileKey: string, host: string, zoom: number, now: number): void {
    this.database.transaction(() => {
      this.database.run(Resources.writeZoomStatement, profileKey, host, zoom, now);
      this.database.run(Resources.removeExcessZoomsStatement, profileKey, Resources.maximumSiteZooms);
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

  public forgetRemoval(): void {
    this.database.run(Resources.forgetRemovalStatement);
  }

  // The sites of the person's own entries, so none that only a page went on to.
  public readVisitedHosts(): readonly string[] {
    return this.database.readAll(Resources.readVisitedHostsStatement).map(t => String(t[Resources.hostColumn]));
  }

  public readClearedHosts(): readonly string[] {
    return this.database.readAll(Resources.readClearedHostsStatement).map(t => String(t[Resources.hostColumn]));
  }

  public completeAgain(host: string): void {
    this.database.run(Resources.removeClearedHostStatement, host);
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

  // What the file kept of sites that have no entry any more.
  private removeUnused(): void {
    this.database.run(Resources.removeUnusedIconsStatement);
    this.database.run(Resources.removeUnusedZoomsStatement, Resources.linkProfile);
  }

  private change(statement: string, ...values: readonly (string | number)[]): boolean {
    return Number(this.database.run(statement, ...values).changes) > 0;
  }

  private static wordsOf(text: string): readonly string[] {
    return text.toLowerCase().split(Resources.wordGapPattern).filter(t => !String.isNullOrEmpty(t)).slice(0, Resources.maximumSearchWords);
  }

  private static visitOf(row: Row): HistoryVisit {
    return new HistoryVisit(Number(row[Resources.idColumn]), String(row[Resources.urlColumn]), String(row[Resources.titleColumn]), Number(row[Resources.visitedAtColumn]));
  }
}
