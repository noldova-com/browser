/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HistoryListing, HistoryRequest } from "@noldova/browser.protocol";
import { ExceptionOptions } from "@noldova/context.exceptions";
import { EraseOutcome, type IModuleLog } from "@noldova/desktop.runtime";

import { HistoryClosedException } from "../exceptions/history-closed.exception.ts";
import { HistoryNotOpenedException } from "../exceptions/history-not-opened.exception.ts";
import type { KeptRemoval } from "../models/kept-removal.ts";
import type { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";
import { HistoryDatabase } from "./history-database.ts";
import { HistoryStore } from "./history-store.ts";
import { TabGroupMemory } from "./tab-group-memory.ts";
import { TabGroupStore } from "./tab-group-store.ts";

// The pages the person visited in their own tabs, and the zoom they gave sites. Every call waits its turn, the first for the file to open. A damaged file is deleted, never
// put aside, since a kept one would hold what the person later removes; a file that a newer version wrote stays as it is, and the history is
// off until that version runs again or the person clears it. No entry's address or title reaches a log or an event.
export class History implements Disposable {
  private readonly folder: string;
  private readonly isSaving: () => boolean;
  private readonly publish: (isRemoval: boolean) => void;
  private readonly publishZooms: () => void;
  private readonly publishGroups: () => void;
  private readonly groupMemory: TabGroupMemory = new TabGroupMemory();
  private readonly log: IModuleLog;
  private database: HistoryDatabase | null = null;
  private failure: HistoryNotOpenedException | null = null;
  private wasOpened: boolean = false;
  private turn: Promise<void> = Promise.resolve();
  private cleaning: NodeJS.Timeout | null = null;
  private overwriting: NodeJS.Timeout | null = null;
  private isClosed: boolean = false;
  // A zoom couldn't be read or saved, so the file doesn't say what the person chose. The next change that is saved ends it. In a file that opened
  // before, one is tried each minute.
  private areZoomsLost: boolean = false;

  public constructor(folder: string, isSaving: () => boolean, publish: (isRemoval: boolean) => void, publishZooms: () => void, publishGroups: () => void, log: IModuleLog) {
    this.folder = folder;
    this.isSaving = isSaving;
    this.publish = publish;
    this.publishZooms = publishZooms;
    this.publishGroups = publishGroups;
    this.log = log;
  }

  // Removes what is too old, soon and once a day. Then also overwrites what it removed, and what the person did if an earlier try failed or never came.
  public start(): void {
    this.cleanLater(Resources.firstCleanMilliseconds);
  }

  // The person may remove the visit's page while the entry waits for its turn, which the last function then says.
  public add(visit: Visit, isByPage: boolean = false, isDropped: () => boolean = () => false): void {
    this.saveWhileOn(store => {
      if (isDropped())
        return false;
      store.add(visit, isByPage);
      return true;
    });
  }

  public move(from: Visit, to: Visit, isDropped: () => boolean = () => false): void {
    this.saveWhileOn(store => !isDropped() && store.move(from, to));
  }

  public name(visit: Visit, title: string): void {
    this.saveWhileOn(store => store.name(visit, title));
  }

  public writeIcon(host: string, image: string): void {
    this.saveWhileOn(store => store.writeIcon(host, image));
  }

  public listAsync(request: HistoryRequest): Promise<HistoryListing> {
    return this.runAsync(store => store.list(request));
  }

  public suggestAsync(typed: string): Promise<HistoryListing> {
    return this.runAsync(store => store.suggest(typed));
  }

  // Each removal settles once no list shows what was removed. The file and its log lose it soon after, once for all removals close together.
  // Answers with the address the visit had, or null when it was gone already. The function hears it before the visit goes, in the same turn, so a save
  // that waits behind this one comes after both. When the function throws, the visit stays and its error passes on as it is: it may tell of damage in
  // another file, for which the history's own must not be deleted.
  public async removeAsync(id: number, prepare: (url: string | null) => void = () => undefined): Promise<string | null> {
    const failures: unknown[] = [];
    const removed: string | null = await this.runAsync(store => {
      const url: string | null = store.readUrl(id);
      try {
        prepare(url);
      }
      catch (error) {
        failures.push(error);
        return url;
      }
      store.remove(id);
      return url;
    });
    if (failures.length > 0)
      throw failures[0];
    this.tellErased();
    return removed;
  }

  // Whether the address field completes the site now decides if it is told to stop.
  public removeSiteAsync(host: string, isCompleted: boolean): Promise<void> {
    return this.eraseAsync(store => store.removeSite(host, isCompleted));
  }

  // A file that can't be opened is deleted, since the person wants nothing of it kept.
  public async clearAsync(hosts: readonly string[]): Promise<void> {
    await this.inTurnAsync(async () => {
      try {
        await this.openAsync();
      }
      catch (error) {
        if (this.isClosed)
          throw error;
        await this.startOverAsync();
      }
    });
    await this.eraseAsync(store => store.clear(hosts));
  }

  // Fails with a file that can't be opened, whose older entries the person keeps.
  public clearSinceAsync(since: number, hosts: readonly string[]): Promise<void> {
    return this.eraseAsync(store => store.clearSince(since, hosts));
  }

  // What Noldova Desktop still has to take out of what it keeps of the open tabs, the latest one last.
  public keptRemovalsAsync(): Promise<readonly KeptRemoval[]> {
    return this.runAsync(store => store.readKeptRemovals());
  }

  // Forgets the ones up to that id. The file and its log lose them soon after, as they do what was removed.
  public async forgetKeptRemovalsAsync(last: number): Promise<void> {
    await this.runAsync(store => store.forgetKeptRemovals(last));
    this.overwriteLater(Resources.overwriteMilliseconds);
  }

  // The groups of tabs the person closed. One closed while saving is off stays in memory only. The change is saved whole or not at all.
  public changeGroupsAsync<T>(change: (groups: TabGroupStore) => T & ([T] extends [PromiseLike<unknown>] ? never : unknown)): Promise<T> {
    return this.runAsync(store => store.changeGroups<T>(change));
  }

  // What the person deleted can't come back anymore, and the windows hear of it.
  public forgetDeletedGroups(): void {
    if (this.groupMemory.listDeleted().length === 0)
      return;
    this.groupMemory.clearDeleted();
    this.publishGroups();
  }

  // Which of the hosts the address field may still complete, the one the person went to most and lately first, and those the history doesn't hold last.
  // None while the file can't say what the person cleared.
  public async completableAsync(hosts: readonly string[]): Promise<readonly string[]> {
    try {
      return await this.runAsync(store => {
        const cleared: ReadonlySet<string> = new Set<string>(store.readClearedHosts());
        const visited: ReadonlyMap<string, number> = new Map<string, number>(store.readVisitedHosts(Date.now()).map((t, index) => [t, index]));
        const placeOf = (host: string): number => visited.get(host) ?? visited.size;
        return hosts.filter(t => !cleared.has(t)).toSorted((a, b) => placeOf(a) - placeOf(b));
      });
    }
    catch (error) {
      if (!(error instanceof HistoryNotOpenedException))
        throw error;
      return [];
    }
  }

  // The sites the person went to that the history still holds and the address field can complete, the one they went to most and lately first. None while the file can't be opened.
  public async visitedHostsAsync(): Promise<readonly string[]> {
    try {
      return await this.runAsync(store => store.readVisitedHosts(Date.now()));
    }
    catch (error) {
      if (!(error instanceof HistoryNotOpenedException))
        throw error;
      return [];
    }
  }

  // The person typed or pressed the site's address again.
  public completeAgain(host: string): void {
    this.save(store => {
      store.completeAgain(host);
      return false;
    });
  }

  // The zoom of each site the person zoomed in the workspace, by host name. Null while none can be kept: saving is off, the file can't be opened, or
  // the last zoom wasn't saved. A page then keeps the zoom the person gives it.
  public async readZoomsAsync(profileKey: string): Promise<ReadonlyMap<string, number> | null> {
    if (!this.isSaving())
      return null;
    try {
      return await this.runAsync(store => this.areZoomsLost ? null : store.readZooms(profileKey));
    }
    catch (error) {
      if (!(error instanceof HistoryNotOpenedException))
        throw error;
      this.loseZooms();
      return null;
    }
  }

  public rememberZoom(profileKey: string, host: string, zoom: number): void {
    if (this.isSaving())
      this.save(store => {
        if (!this.isSaving())
          return false;
        if (this.changeZoom(() => store.writeZoom(profileKey, host, zoom, Date.now())))
          this.overwriteLater(Resources.overwriteMilliseconds);
        return true;
      }, () => this.tellSaved(false, true));
  }

  // Also while saving is off, since the person wants it gone.
  public forgetZoom(profileKey: string, host: string): void {
    this.save(store => {
      const isChanged: boolean = this.changeZoom(() => store.removeZoom(profileKey, host));
      if (isChanged)
        this.overwriteLater(Resources.overwriteMilliseconds);
      return isChanged;
    }, () => this.tellSaved(false, true));
  }

  // The history of the person's own tabs stays. Theirs go with it in `clearAsync`.
  public async clearZoomsAsync(profileKey: string): Promise<void> {
    if (!await this.runAsync(store => store.clearZooms(profileKey)))
      return;
    this.overwriteLater(Resources.overwriteMilliseconds);
    this.tellSaved(false, true);
  }

  public [Symbol.dispose](): void {
    this.isClosed = true;
    if (!Object.isNull(this.cleaning))
      clearTimeout(this.cleaning);
    this.cancelOverwrite();
    this.database?.close();
    this.database = null;
  }

  private changeZoom(change: () => boolean): boolean {
    try {
      return change();
    }
    catch (error) {
      this.loseZooms();
      throw error;
    }
  }

  // The person may turn saving off while the change waits for its turn.
  private saveWhileOn(change: (store: HistoryStore) => boolean): void {
    if (this.isSaving())
      this.save(store => this.isSaving() && change(store));
  }

  private save(change: (store: HistoryStore, database: HistoryDatabase) => boolean | Promise<boolean>, tell: () => void = () => this.tellSaved(true, false)): void {
    this.runAsync(change)
      .then(isChanged => {
        if (isChanged)
          tell();
      })
      .catch((error: unknown) => {
        // The log has said once that the file can't be opened.
        if (!(error instanceof HistoryClosedException || error instanceof HistoryNotOpenedException))
          this.log.write(Resources.formatHistoryNotSaved(String(error)));
      });
  }

  private cleanLater(milliseconds: number): void {
    this.cleaning = setTimeout(() => {
      this.cleanLater(Resources.cleanHistoryMilliseconds);
      this.save(async (store, database) => {
        // Told first, so that the overwriting finds the zooms kept again and tells nothing of its own.
        if (store.clean(Date.now()))
          this.tellSaved(true, true);
        await this.overwriteAsync(store, database);
        return false;
      });
    }, milliseconds);
    this.cleaning.unref();
  }

  private async eraseAsync<T>(change: (store: HistoryStore) => T): Promise<T> {
    const changed: T = await this.runAsync(change);
    this.tellErased();
    return changed;
  }

  private tellErased(): void {
    this.overwriteLater(Resources.overwriteMilliseconds);
    this.tellSaved(true, true);
  }

  // Every window reads the zooms again, so all of them follow the sites' zooms, or none does. An app with workspaces may save nothing for long, so
  // the file is tried again by itself. One that never opened stays as it is until the person clears the history or the app starts again.
  private loseZooms(): void {
    if (this.areZoomsLost)
      return;
    this.areZoomsLost = true;
    this.publishZooms();
    if (this.wasOpened && Object.isNull(this.overwriting))
      this.overwriteLater(Resources.overwriteAgainMilliseconds);
  }

  // Something was saved, which ends the time without zooms. That and a change of the zooms themselves are told as one, since every window reads
  // all of them again each time. Only a removal of entries is told as a change of both, as the zoom of a site goes with its last entry.
  private tellSaved(areEntriesChanged: boolean, areZoomsChanged: boolean): void {
    const areZoomsRead: boolean = areZoomsChanged || this.areZoomsLost;
    this.areZoomsLost = false;
    if (areEntriesChanged)
      this.publish(areZoomsChanged);
    if (areZoomsRead)
      this.publishZooms();
  }

  private runAsync<T>(work: (store: HistoryStore, database: HistoryDatabase) => T | Promise<T>): Promise<T> {
    // The person may turn saving on or off while the work waits for its turn. A group is written only when it was on both then and now.
    const wasSaving: boolean = this.isSaving();
    return this.inTurnAsync(async () => {
      try {
        return await this.useAsync(await this.openAsync(), work, wasSaving);
      }
      catch (error) {
        if (this.isClosed || !HistoryDatabase.isDamage(error))
          throw error;
        this.log.write(Resources.formatHistoryStartedOver(String(error)));
        return await this.useAsync(await this.startOverAsync(), work, wasSaving);
      }
    });
  }

  private async useAsync<T>(database: HistoryDatabase, work: (store: HistoryStore, database: HistoryDatabase) => T | Promise<T>, wasSaving: boolean): Promise<T> {
    await database.backgroundSaves.readyAsync();
    if (this.isClosed)
      throw new HistoryClosedException();
    const store: HistoryStore = new HistoryStore(database, new TabGroupStore(database, this.groupMemory, wasSaving && this.isSaving()));
    const result: T = await work(store, database);
    if (store.groups.hasRemoved)
      this.overwriteLater(Resources.overwriteMilliseconds);
    if (store.groups.isChanged)
      this.publishGroups();
    // A flush that fails says so in the runtime's diagnostics, and the next change flushes again.
    database.backgroundSaves.savedAsync().catch(() => undefined);
    return result;
  }

  private async openAsync(): Promise<HistoryDatabase> {
    if (!Object.isNull(this.database))
      return this.database;
    // A file that opened before may open again, as once a full disk has space. The log says once that it doesn't.
    const isLogged: boolean = !Object.isNull(this.failure);
    if (!Object.isNull(this.failure) && !this.wasOpened)
      throw this.failure;
    try {
      return await this.openFileAsync();
    }
    catch (error) {
      if (this.isClosed || HistoryDatabase.isDamage(error))
        throw error;
      this.failure = new HistoryNotOpenedException(String(error), new ExceptionOptions(error));
      if (!isLogged)
        this.log.write(this.failure.message);
      throw this.failure;
    }
  }

  private async openFileAsync(): Promise<HistoryDatabase> {
    if (this.isClosed)
      throw new HistoryClosedException();
    const database: HistoryDatabase = await HistoryDatabase.openAsync(this.folder);
    // The module may have stopped while the file opened.
    if (this.hasClosed()) {
      database.close();
      throw new HistoryClosedException();
    }
    this.database = database;
    this.failure = null;
    this.wasOpened = true;
    return database;
  }

  private hasClosed(): boolean {
    return this.isClosed;
  }

  // The file may have held notes of what to take out of what is kept of the open tabs, so all of that goes.
  private async startOverAsync(): Promise<HistoryDatabase> {
    this.database?.close();
    this.database = null;
    await HistoryDatabase.deleteAsync(this.folder);
    this.failure = null;
    const database: HistoryDatabase = await this.openFileAsync();
    await database.backgroundSaves.readyAsync();
    if (this.isClosed)
      throw new HistoryClosedException();
    new HistoryStore(database).noteAllKept();
    this.publishGroups();
    return database;
  }

  // Writes the file anew without what was removed. The file notes that a removal waits until neither it nor its log holds one any more.
  private async overwriteAsync(store: HistoryStore, database: HistoryDatabase): Promise<void> {
    if (this.areZoomsLost && !this.triesChange(store))
      return;
    this.cancelOverwrite();
    if (!store.hasRemoval())
      return;
    // Set first, so the next try comes however this one ends.
    this.overwriteLater(Resources.overwriteAgainMilliseconds);
    const outcome: EraseOutcome = await database.eraseAsync();
    if (this.isClosed)
      throw new HistoryClosedException();
    if (outcome === EraseOutcome.Failed)
      this.closeSound(database);
    if (outcome !== EraseOutcome.Erased) {
      this.log.write(Resources.formatHistoryNotOverwritten(outcome));
      return;
    }
    // Until the background saves have begun the emptied log, a change would hold up the runtime for a write to the disk.
    await database.backgroundSaves.readyAsync();
    if (this.isClosed)
      throw new HistoryClosedException();
    store.forgetRemoval();
    this.cancelOverwrite();
  }

  // Only a change that is saved proves that zooms can be kept again: on a full disk the file still opens and reads. The log said so when the zoom
  // wasn't saved, so it says nothing of another try.
  private triesChange(store: HistoryStore): boolean {
    try {
      store.noteRemoval();
    }
    catch (error) {
      if (HistoryDatabase.isDamage(error))
        throw error;
      return false;
    }
    this.tellSaved(false, false);
    return true;
  }

  // Noldova Desktop's background saves may have ended, as on a full disk, and only a newly opened file has them again. So the next call opens it anew.
  private closeSound(database: HistoryDatabase): void {
    database.check();
    this.database = null;
    database.close();
  }

  private overwriteLater(milliseconds: number): void {
    this.cancelOverwrite();
    this.overwriting = setTimeout(() => {
      // Set first, so the next try comes also when the file can't be opened for this one.
      this.overwriteLater(Resources.overwriteAgainMilliseconds);
      this.save(async (store, database) => {
        await this.overwriteAsync(store, database);
        return false;
      });
    }, milliseconds);
    this.overwriting.unref();
  }

  private cancelOverwrite(): void {
    if (!Object.isNull(this.overwriting))
      clearTimeout(this.overwriting);
    this.overwriting = null;
  }

  private inTurnAsync<T>(work: () => Promise<T>): Promise<T> {
    const result: Promise<T> = this.turn.then(work);
    this.turn = result.then(() => undefined, () => undefined);
    return result;
  }
}
