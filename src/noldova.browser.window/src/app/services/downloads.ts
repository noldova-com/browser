/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { type WebViewDownload, WebViewDownloadState } from "@noldova/desktop.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { DownloadRow } from "../models/download-row.ts";

// The downloads of this window's tabs, the newest first. Nothing of them is kept once the window closes.
export class Downloads {
  private readonly context: IWindowPartContext;
  private readonly findPage: (view: string) => string | null;
  private readonly current: WritableSignal<readonly DownloadRow[]> = signal([]);
  private readonly unsaid: WritableSignal<readonly string[]> = signal([]);
  // The downloads whose question already opened the list once.
  private readonly asked: Set<string> = new Set<string>();
  // The last try to show each download's file, while it has no answer.
  private readonly showing: Map<string, Promise<boolean>> = new Map<string, Promise<boolean>>();
  private readonly stop: () => void;

  public readonly rows: Signal<readonly DownloadRow[]> = this.current.asReadonly();
  public readonly announcements: Signal<readonly string[]> = this.unsaid.asReadonly();
  public readonly hasEnded: Signal<boolean> = computed(() => this.rows().some(t => t.isEnded));
  public readonly isMoving: Signal<boolean> = computed(() => this.rows().some(t => t.isMoving));
  // How much of all that runs is here, or null while one's size isn't known.
  public readonly fraction: Signal<number | null> = computed(() => {
    const moving: readonly DownloadRow[] = this.rows().filter(t => t.isMoving);
    if (moving.some(t => Object.isNull(t.fraction)))
      return null;
    const total: number = moving.reduce((sum, t) => sum + t.download.total, 0);
    return total === 0 ? null : moving.reduce((sum, t) => sum + t.download.received, 0) / total;
  });

  public constructor(context: IWindowPartContext, findPage: (view: string) => string | null, onChange: (download: WebViewDownload) => void) {
    this.context = context;
    this.findPage = findPage;
    this.stop = context.webViews.onDownload(download => {
      this.receive(download);
      onChange(download);
    });
  }

  // The part may start again in a window whose downloads go on.
  public async readAsync(): Promise<void> {
    try {
      const listed: readonly WebViewDownload[] = await this.context.webViews.downloadsAsync();
      const heard: readonly DownloadRow[] = this.rows();
      const older: readonly DownloadRow[] = listed.toReversed().map(t => heard.find(u => u.id === t.id) ?? this.add(t));
      this.current.set([...heard.filter(t => !listed.some(u => u.id === t.id)), ...older]);
    }
    catch (error) {
      this.context.log(Resources.formatDownloadsNotRead(error));
    }
  }

  // The newest download of the view that waits for the person.
  public waitingIn(view: string): string | null {
    return this.rows().find(t => t.isWaiting && t.download.view === view)?.id ?? null;
  }

  // Whether the list still has to open for the question, which it does once.
  public takeQuestion(id: string): boolean {
    const isNew: boolean = !this.asked.has(id);
    this.asked.add(id);
    return isNew;
  }

  // One tab of the window says each of them, whichever shows first.
  public takeAnnouncements(): readonly string[] {
    const taken: readonly string[] = this.unsaid();
    if (taken.length > 0)
      this.unsaid.set([]);
    return taken;
  }

  public allowAsync(id: string): Promise<void> {
    return this.actAsync(this.context.webViews.allowDownloadAsync(id));
  }

  public pauseAsync(id: string): Promise<void> {
    return this.actAsync(this.context.webViews.pauseDownloadAsync(id));
  }

  public resumeAsync(id: string): Promise<void> {
    return this.actAsync(this.context.webViews.resumeDownloadAsync(id));
  }

  public cancelAsync(id: string): Promise<void> {
    return this.actAsync(this.context.webViews.cancelDownloadAsync(id));
  }

  // Noldova Desktop never opens a program or a script, so the row then offers only its folder.
  public async openAsync(id: string): Promise<void> {
    if (await this.isDoneAsync(this.context.webViews.openDownloadAsync(id)))
      return;
    this.current.update(t => t.map(u => u.id === id ? u.refuseOpen() : u));
    this.say(Resources.downloadNotOpened);
  }

  public async showInFolderAsync(id: string): Promise<void> {
    const showing: Promise<boolean> = this.isDoneAsync(this.context.webViews.showDownloadAsync(id));
    this.showing.set(id, showing);
    const isShown: boolean = await showing;
    // The person pressed again meanwhile, and that try's answer counts, whichever comes first.
    if (this.showing.get(id) !== showing)
      return;
    this.showing.delete(id);
    this.current.update(t => t.map(u => u.id === id ? u.noteShown(isShown) : u));
    if (!isShown)
      this.say(Resources.downloadNotShown);
  }

  // Takes the ended ones out of the list. Their files stay.
  public async clearAsync(): Promise<void> {
    await Promise.all(this.rows().filter(t => t.isEnded).map(async ({ id }) => {
      if (await this.isDoneAsync(this.context.webViews.removeDownloadAsync(id)))
        this.current.update(t => t.filter(u => u.id !== id));
    }));
  }

  public close(): void {
    this.stop();
    this.current.set([]);
    this.unsaid.set([]);
  }

  private receive(download: WebViewDownload): void {
    const known: DownloadRow | undefined = this.rows().find(t => t.id === download.id);
    const row: DownloadRow = known?.with(download) ?? this.add(download);
    this.current.update(t => Object.isUndefined(known) ? [row, ...t] : t.map(u => u.id === row.id ? row : u));
    const isNews: boolean = known?.state !== row.state || known.download.failure !== row.download.failure;
    if (isNews && (row.state !== WebViewDownloadState.Progressing || !known?.isPaused))
      this.say(Resources.formatDownloadAnnouncement(row));
  }

  private add(download: WebViewDownload): DownloadRow {
    return new DownloadRow(download, this.findPage(download.view));
  }

  private say(message: string | null): void {
    if (!Object.isNull(message))
      this.unsaid.update(t => [...t, message]);
  }

  private async actAsync(action: Promise<boolean>): Promise<void> {
    await this.isDoneAsync(action);
  }

  private async isDoneAsync(action: Promise<boolean>): Promise<boolean> {
    try {
      return await action;
    }
    catch (error) {
      this.context.log(Resources.formatDownloadNotChanged(error));
      return false;
    }
  }
}
