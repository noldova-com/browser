/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HistoryListing, HistoryRequest } from "@noldova/browser.protocol";
import { ExceptionOptions } from "@noldova/context.exceptions";
import { DatabaseBusyException, type IModuleLog } from "@noldova/desktop.runtime";

import { HistoryClosedException } from "../exceptions/history-closed.exception.ts";
import { HistoryNotOpenedException } from "../exceptions/history-not-opened.exception.ts";
import type { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";
import { HistoryDatabase } from "./history-database.ts";
import { HistoryStore } from "./history-store.ts";

// The pages the person visited in their own tabs. Every call waits its turn, the first for the file to open. A damaged file is deleted, never
// put aside, since a kept one would hold what the person later removes; a file that a newer version wrote stays as it is, and the history is
// off until that version runs again or the person clears it. No entry's address or title reaches a log or an event.
export class History implements Disposable {
  private readonly folder: string;
  private readonly isSaving: () => boolean;
  private readonly publish: () => void;
  private readonly log: IModuleLog;
  private database: HistoryDatabase | null = null;
  private failure: HistoryNotOpenedException | null = null;
  private turn: Promise<void> = Promise.resolve();
  private cleaning: NodeJS.Timeout | null = null;
  private reclaiming: NodeJS.Timeout | null = null;
  private isClosed: boolean = false;

  public constructor(folder: string, isSaving: () => boolean, publish: () => void, log: IModuleLog) {
    this.folder = folder;
    this.isSaving = isSaving;
    this.publish = publish;
    this.log = log;
  }

  // Removes what is too old, soon and once a day. The first time also overwrites what an earlier run removed and couldn't overwrite.
  public start(): void {
    this.cleanLater(Resources.firstCleanMilliseconds);
  }

  public add(visit: Visit): void {
    this.saveWhileOn(store => {
      store.add(visit);
      return true;
    });
  }

  public move(from: Visit, to: Visit): void {
    this.saveWhileOn(store => {
      store.move(from, to);
      return true;
    });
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

  // Each removal settles once the file and its log no longer hold what was removed, or once that waits for another reader of the file.
  public removeAsync(id: number): Promise<void> {
    return this.eraseAsync(store => store.remove(id));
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

  // Which of the hosts the address field may still complete. None while the file can't say what the person cleared.
  public async completableAsync(hosts: readonly string[]): Promise<readonly string[]> {
    try {
      const cleared: ReadonlySet<string> = new Set<string>(await this.runAsync(store => store.readClearedHosts()));
      return hosts.filter(t => !cleared.has(t));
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

  public [Symbol.dispose](): void {
    this.isClosed = true;
    if (!Object.isNull(this.cleaning))
      clearTimeout(this.cleaning);
    this.cancelReclaim();
    this.database?.close();
    this.database = null;
  }

  // The person may turn saving off while the change waits for its turn.
  private saveWhileOn(change: (store: HistoryStore) => boolean): void {
    if (this.isSaving())
      this.save(store => this.isSaving() && change(store));
  }

  private save(change: (store: HistoryStore) => boolean | Promise<boolean>): void {
    this.runAsync(change)
      .then(isChanged => {
        if (isChanged)
          this.publish();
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
      this.save(async store => {
        const isChanged: boolean = store.clean(Date.now());
        await this.reclaimAsync();
        return isChanged;
      });
    }, milliseconds);
    this.cleaning.unref();
  }

  private async eraseAsync(change: (store: HistoryStore) => void): Promise<void> {
    await this.runAsync(async store => {
      change(store);
      await this.reclaimAsync();
    });
    this.publish();
  }

  private runAsync<T>(work: (store: HistoryStore) => T | Promise<T>): Promise<T> {
    return this.inTurnAsync(async () => {
      try {
        return await this.useAsync(await this.openAsync(), work);
      }
      catch (error) {
        if (this.isClosed || !HistoryDatabase.isDamage(error))
          throw error;
        this.log.write(Resources.formatHistoryStartedOver(String(error)));
        return await this.useAsync(await this.startOverAsync(), work);
      }
    });
  }

  private async useAsync<T>(database: HistoryDatabase, work: (store: HistoryStore) => T | Promise<T>): Promise<T> {
    await database.backgroundSaves.readyAsync();
    if (this.isClosed)
      throw new HistoryClosedException();
    const result: T = await work(new HistoryStore(database));
    // A flush that fails says so in the runtime's diagnostics, and the next change flushes again.
    database.backgroundSaves.savedAsync().catch(() => undefined);
    return result;
  }

  private async openAsync(): Promise<HistoryDatabase> {
    if (!Object.isNull(this.database))
      return this.database;
    if (!Object.isNull(this.failure))
      throw this.failure;
    try {
      return await this.openFileAsync();
    }
    catch (error) {
      if (this.isClosed || HistoryDatabase.isDamage(error))
        throw error;
      this.failure = new HistoryNotOpenedException(String(error), new ExceptionOptions(error));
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
    return database;
  }

  private hasClosed(): boolean {
    return this.isClosed;
  }

  private async startOverAsync(): Promise<HistoryDatabase> {
    this.database?.close();
    this.database = null;
    await HistoryDatabase.deleteAsync(this.folder);
    this.failure = null;
    return this.openFileAsync();
  }

  // Overwrites what was deleted, in the file and its log. Another reader of the file can hold that off, so it is tried again soon.
  private async reclaimAsync(): Promise<void> {
    this.cancelReclaim();
    for (const pause of [...Resources.reclaimPauses, null])
      try {
        await this.database?.reclaimSpaceAsync();
        return;
      }
      catch (error) {
        if (!(error instanceof DatabaseBusyException))
          throw error;
        if (Object.isNull(pause)) {
          this.log.write(Resources.formatHistoryNotReclaimed(String(error)));
          this.reclaimLater();
          return;
        }
        await new Promise<void>(resolve => void setTimeout(resolve, pause));
      }
  }

  private reclaimLater(): void {
    if (this.isClosed)
      return;
    this.reclaiming = setTimeout(() => this.save(() => this.reclaimAsync().then(() => false)), Resources.reclaimAgainMilliseconds);
    this.reclaiming.unref();
  }

  private cancelReclaim(): void {
    if (!Object.isNull(this.reclaiming))
      clearTimeout(this.reclaiming);
    this.reclaiming = null;
  }

  private inTurnAsync<T>(work: () => Promise<T>): Promise<T> {
    const result: Promise<T> = this.turn.then(work);
    this.turn = result.then(() => undefined, () => undefined);
    return result;
  }
}
