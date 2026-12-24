/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HistoryListing, HistoryRequest } from "@noldova/browser.protocol";
import { ExceptionOptions } from "@noldova/context.exceptions";
import type { IModuleLog } from "@noldova/desktop.runtime";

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
  private overwriting: NodeJS.Timeout | null = null;
  private isClosed: boolean = false;

  public constructor(folder: string, isSaving: () => boolean, publish: () => void, log: IModuleLog) {
    this.folder = folder;
    this.isSaving = isSaving;
    this.publish = publish;
    this.log = log;
  }

  // Removes what is too old, soon and once a day. Then also overwrites what the person removed, if an earlier try failed or never came.
  public start(): void {
    this.cleanLater(Resources.firstCleanMilliseconds);
  }

  public add(visit: Visit, isByPage: boolean = false): void {
    this.saveWhileOn(store => {
      store.add(visit, isByPage);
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

  // Each removal settles once no list shows what was removed. The file and its log lose it soon after, once for all removals close together.
  // The address of the visit, or null when it is gone already.
  public removeAsync(id: number): Promise<string | null> {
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
    this.cancelOverwrite();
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
      this.save(store => {
        const isChanged: boolean = store.clean(Date.now());
        this.overwrite(store);
        return isChanged;
      });
    }, milliseconds);
    this.cleaning.unref();
  }

  private async eraseAsync<T>(change: (store: HistoryStore) => T): Promise<T> {
    const changed: T = await this.runAsync(change);
    this.overwriteLater(Resources.overwriteMilliseconds);
    this.publish();
    return changed;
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

  // Writes the file anew without what the person removed, and empties its log. Another reader of the file or a full disk can hold that off.
  private overwrite(store: HistoryStore): void {
    this.cancelOverwrite();
    try {
      if (store.hasRemoval()) {
        this.database?.rewrite();
        store.forgetRemoval();
      }
      this.database?.emptyLog();
    }
    catch (error) {
      if (this.isClosed)
        throw new HistoryClosedException();
      if (HistoryDatabase.isDamage(error))
        throw error;
      this.log.write(Resources.formatHistoryNotOverwritten(String(error)));
      this.overwriteLater(Resources.overwriteAgainMilliseconds);
    }
  }

  private overwriteLater(milliseconds: number): void {
    this.cancelOverwrite();
    this.overwriting = setTimeout(() => this.save(store => {
      this.overwrite(store);
      return false;
    }), milliseconds);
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
