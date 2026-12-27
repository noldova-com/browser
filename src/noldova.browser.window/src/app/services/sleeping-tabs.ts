/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";
import { WebViewSleepAnswer } from "@noldova/desktop.protocol";
import type { IWebViewHandle, IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import type { PaneTab } from "../models/pane-tab.ts";
import { SiteSetting } from "./site-setting.ts";

// Which of the window's tabs sleep. A tab nobody has looked at for the time in Settings gives its page's memory back, and the person may put one to sleep at once.
export class SleepingTabs {
  private readonly context: IWindowPartContext;
  private readonly openTabs: () => readonly PaneTab[];
  private readonly isInUse: (tab: PaneTab) => boolean;
  private readonly putAway: (tab: PaneTab, url: string) => boolean;
  private readonly awakeSites: SiteSetting;
  // Runs only while a page is open.
  private timer: ReturnType<typeof setInterval> | null = null;
  // A signal, so a menu that opens as another tab comes forward asks again once this tab has left the view.
  private readonly inView: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  private readonly lastInView: Map<string, number> = new Map<string, number>();
  // The tabs Noldova Desktop is putting to sleep now. One it never answers for stays awake.
  private readonly falling: Set<PaneTab> = new Set<PaneTab>();
  private readonly current: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  // What Noldova Desktop last said of each tab the person opened the menu of.
  private readonly answers: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map<string, boolean>());
  // Changes a second after a menu asked for its row.
  private readonly round: WritableSignal<number> = signal(0);
  private renewal: ReturnType<typeof setInterval> | null = null;

  public readonly instances: Signal<ReadonlySet<string>> = this.current.asReadonly();

  // The second function tells whether something Browser itself knows of keeps a tab awake, and the third keeps a tab whose view sleeps until it shows again,
  // unless the tab closed meanwhile.
  public constructor(context: IWindowPartContext, openTabs: () => readonly PaneTab[], isInUse: (tab: PaneTab) => boolean, putAway: (tab: PaneTab, url: string) => boolean) {
    this.context = context;
    this.openTabs = openTabs;
    this.isInUse = isInUse;
    this.putAway = putAway;
    this.awakeSites = new SiteSetting(context, Resources.awakeSitesSetting, t => Resources.formatIgnoredAwakeSites(t));
  }

  // The time a tab waits for starts when it was last in view, when its page opened, when it was last heard, or when its page last refused to close.
  public noteOpened(instance: string): void {
    this.lastInView.set(instance, Date.now());
    this.timer ??= setInterval(() => this.check(), Resources.sleepCheckInterval);
  }

  public noteView(instance: string, isInView: boolean): void {
    if (this.isInView(instance) === isInView)
      return;
    this.inView.set(new Set<string>(isInView ? [...this.inView(), instance] : [...this.inView()].filter(t => t !== instance)));
    if (!isInView && this.lastInView.has(instance))
      this.lastInView.set(instance, Date.now());
  }

  public isInView(instance: string): boolean {
    return this.inView().has(instance);
  }

  // Whether the person may put the tab to sleep. The row is unavailable until Noldova Desktop answered for the page. A menu keeps what it got until a
  // signal it read changes, also until the next time it opens, and most of what keeps a tab awake is none, so it asks anew each second while it shows.
  public canSleep(instance: string): boolean {
    const tab: PaneTab | undefined = this.openTabs().find(t => t.id === instance);
    if (Object.isUndefined(tab) || Object.isNull(tab.view))
      return false;
    const { view }: PaneTab = tab;
    this.round();
    this.renewal ??= setInterval(() => this.renew(), Resources.sleepRowInterval);
    if (!this.isFree(tab))
      return false;
    void Promise.resolve().then(() => this.askAsync(tab, view));
    return this.answers().get(instance) === true;
  }

  public async sleepAsync(instance: string): Promise<void> {
    const tab: PaneTab | undefined = this.openTabs().find(t => t.id === instance);
    if (!Object.isUndefined(tab))
      await this.putAsync(tab);
  }

  // The tab shows again, so its page opens. Whether it slept.
  public wake(instance: string): boolean {
    if (!this.current().has(instance))
      return false;
    this.current.set(new Set<string>([...this.current()].filter(t => t !== instance)));
    return true;
  }

  public forget(instance: string): void {
    this.wake(instance);
    this.noteView(instance, false);
    this.lastInView.delete(instance);
    this.answer(instance, null);
  }

  public close(): void {
    this.stop();
    this.endRenewal();
    this.current.set(new Set<string>());
    this.answers.set(new Map<string, boolean>());
  }

  private stop(): void {
    if (!Object.isNull(this.timer))
      clearInterval(this.timer);
    this.timer = null;
  }

  private renew(): void {
    this.endRenewal();
    this.round.update(t => t + 1);
  }

  private endRenewal(): void {
    if (!Object.isNull(this.renewal))
      clearInterval(this.renewal);
    this.renewal = null;
  }

  private check(): void {
    if (this.openTabs().length === 0)
      this.stop();
    if (this.context.readSetting(Resources.tabSleepSetting) !== true)
      return;
    const latest: number = Date.now() - Number(this.context.readSetting(Resources.sleepAfterSetting)) * Resources.minute;
    for (const [instance, lastInView] of this.lastInView)
      void (lastInView <= latest ? this.sleepAsync(instance) : this.listenAsync(instance));
  }

  // A page heard before its time is over counts as used, so a silent moment later, such as between two songs, doesn't end the music.
  private async listenAsync(instance: string): Promise<void> {
    const tab: PaneTab | undefined = this.openTabs().find(t => t.id === instance);
    if (!Object.isUndefined(tab) && !Object.isNull(tab.view) && this.isFree(tab))
      this.noteAnswer(tab, await SleepingTabs.findReasonAsync(tab.view));
  }

  // A video in the small window counts as watched, so its tab's time starts again as it leaves it.
  // A page that refuses to close has run what it does then, such as saving a draft, so it isn't asked again each minute.
  private noteAnswer(tab: PaneTab, answer: WebViewSleepAnswer | null): void {
    if (answer === WebViewSleepAnswer.Sound || answer === WebViewSleepAnswer.PictureInPicture || answer === WebViewSleepAnswer.RefusesToClose)
      this.lastInView.set(tab.id, Date.now());
  }

  private isFree(tab: PaneTab): boolean {
    return !this.isInView(tab.id) && !this.falling.has(tab) && !this.isInUse(tab) && !this.awakeSites.read().matches(tab.controller.status.url);
  }

  // Noldova Desktop looks at the page itself once more as it ends it, and leaves it as it is when anything speaks against that.
  private async putAsync(tab: PaneTab): Promise<void> {
    const { view }: PaneTab = tab;
    if (Object.isNull(view) || !this.isFree(tab))
      return;
    const { url } = tab.controller.status;
    this.falling.add(tab);
    try {
      const answer: WebViewSleepAnswer = await view.sleepAsync();
      this.noteAnswer(tab, answer);
      if (answer === WebViewSleepAnswer.Asleep && this.putAway(tab, url))
        this.current.set(new Set<string>([...this.current(), tab.id]));
    }
    catch (error) {
      this.context.log(Resources.formatTabNotAsleep(error));
    }
    finally {
      this.falling.delete(tab);
    }
  }

  // An answer that comes after the tab closed says nothing of the one that may come back in its place.
  private async askAsync(tab: PaneTab, view: IWebViewHandle): Promise<void> {
    const maySleep: boolean = Object.isNull(await SleepingTabs.findReasonAsync(view));
    if (this.openTabs().includes(tab))
      this.answer(tab.id, maySleep);
  }

  // A view that closed meanwhile can't sleep.
  private static async findReasonAsync(view: IWebViewHandle): Promise<WebViewSleepAnswer | null> {
    try {
      return await view.findAwakeReasonAsync();
    }
    catch {
      return WebViewSleepAnswer.NoPage;
    }
  }

  private answer(instance: string, maySleep: boolean | null): void {
    if ((this.answers().get(instance) ?? null) === maySleep)
      return;
    const next: Map<string, boolean> = new Map<string, boolean>(this.answers());
    if (Object.isNull(maySleep))
      next.delete(instance);
    else
      next.set(instance, maySleep);
    this.answers.set(next);
  }
}
