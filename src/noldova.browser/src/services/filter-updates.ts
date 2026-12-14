/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FilterLists } from "@noldova/browser.protocol";
import type { IModuleLog } from "@noldova/desktop.runtime";

import type { FilterDownloaded } from "../models/filter-downloaded.ts";
import type { StoredFilters } from "../models/stored-filters.ts";
import { Resources } from "../resources.ts";
import type { AdBlockEngine } from "./ad-block-engine.ts";
import { FilterCompilation } from "./filter-compilation.ts";
import type { FilterDownloads } from "./filter-downloads.ts";
import type { FilterStore } from "./filter-store.ts";

export class FilterUpdates implements Disposable {
  private readonly downloads: FilterDownloads;
  private readonly store: FilterStore;
  private readonly log: IModuleLog;
  private readonly onChanged: () => void;
  private readonly closing: AbortController = new AbortController();
  private stored: StoredFilters | null = null;
  private running: Promise<void> | null = null;
  private loading: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  private hasFailed: boolean = false;
  private isOn: boolean = false;

  public constructor(downloads: FilterDownloads, store: FilterStore, log: IModuleLog, onChanged: () => void) {
    this.downloads = downloads;
    this.store = store;
    this.log = log;
    this.onChanged = onChanged;
  }

  public get engine(): AdBlockEngine | null {
    return this.stored?.engine ?? null;
  }

  public get state(): FilterLists {
    return new FilterLists(this.downloads.lists.map(t => t.title), this.stored?.updatedAt ?? null, !Object.isNull(this.running), this.hasFailed);
  }

  // The lists update only while the blocker is on, so a person who turned it off makes no requests for them.
  public async turnAsync(isOn: boolean): Promise<void> {
    this.isOn = isOn;
    this.cancelTimer();
    if (!isOn)
      return;
    await (this.loading ??= this.loadAsync());
    this.schedule(Object.isNull(this.stored) ? 0 : this.stored.updatedAt + FilterUpdates.pauseAfter(this.stored.isWhole) - Date.now());
  }

  public updateAsync(): Promise<void> {
    if (!Object.isNull(this.running))
      return this.running;
    this.cancelTimer();
    const running: Promise<void> = this.runAsync();
    this.running = running;
    this.onChanged();
    return running;
  }

  public [Symbol.dispose](): void {
    this.closing.abort();
    this.cancelTimer();
  }

  private async loadAsync(): Promise<void> {
    try {
      const stored: StoredFilters | null = await this.store.readAsync();
      if (Object.isNull(this.stored) && !this.closing.signal.aborted) {
        this.stored = stored;
        this.hasFailed = stored?.isWhole === false;
        this.onChanged();
      }
    }
    catch (error: unknown) {
      this.log.write(Resources.formatFiltersNotRead(String(error)));
    }
  }

  private async runAsync(): Promise<void> {
    const { signal } = this.closing;
    try {
      const downloaded: FilterDownloaded = await this.downloads.readAsync(signal);
      const { texts, failures }: FilterDownloaded = downloaded;
      const bytes: Uint8Array = await FilterCompilation.runAsync(texts, signal);
      await this.downloads.keepAsync(downloaded);
      this.stored = await this.store.writeAsync(bytes, Date.now(), failures.length === 0);
      this.hasFailed = !this.stored.isWhole;
      if (this.hasFailed)
        this.log.write(Resources.formatFiltersPartlyUpdated(failures.join(" ")));
    }
    catch (error: unknown) {
      this.hasFailed = true;
      if (!signal.aborted)
        this.log.write(Resources.formatFiltersNotUpdated(String(error)));
    }
    this.running = null;
    if (signal.aborted)
      return;
    this.onChanged();
    this.schedule(FilterUpdates.pauseAfter(!this.hasFailed));
  }

  private static pauseAfter(isWhole: boolean): number {
    return isWhole ? Resources.filterUpdateMilliseconds : Resources.filterRetryMilliseconds;
  }

  private schedule(milliseconds: number): void {
    this.cancelTimer();
    if (!this.isOn || this.closing.signal.aborted || !Object.isNull(this.running))
      return;
    this.timer = setTimeout(() => void this.updateAsync(), Math.max(0, milliseconds));
    this.timer.unref();
  }

  private cancelTimer(): void {
    if (!Object.isNull(this.timer))
      clearTimeout(this.timer);
    this.timer = null;
  }
}
