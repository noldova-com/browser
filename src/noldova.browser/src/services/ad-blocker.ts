/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState, PageBlocking, SiteList } from "@noldova/browser.protocol";
import { type WebViewDocument, type WebViewInfo, type WebViewInjection, type WebViewRequest, WebViewVerdict } from "@noldova/desktop.protocol";
import type { IModuleSettings, IRuntimeWebViews, IWebViewFilter, WebViewProtocolEvent } from "@noldova/desktop.runtime";

import { BlockedPage } from "../models/blocked-page.ts";
import { LoadStart } from "../models/load-start.ts";
import { Resources } from "../resources.ts";
import type { JsonValue } from "../types/json-value.ts";
import type { AdBlockEngine } from "./ad-block-engine.ts";
import { JsonShapes } from "./json-shapes.ts";
import { NavigationEvents } from "./navigation-events.ts";
import type { TrackingProtection } from "./tracking-protection.ts";

export class AdBlocker implements IWebViewFilter, Disposable {
  private readonly webViews: IRuntimeWebViews;
  private readonly settings: IModuleSettings;
  private readonly readEngine: () => AdBlockEngine | null;
  private readonly tracking: TrackingProtection;
  private readonly publish: (blocking: PageBlocking) => void;
  private readonly pages: Map<string, BlockedPage> = new Map<string, BlockedPage>();
  // The page each view asked for last, which becomes its page only once the engine shows it: a download or an answer with no content never does.
  private readonly loads: Map<string, BlockedPage> = new Map<string, BlockedPage>();
  private readonly stops: Map<string, () => void> = new Map<string, () => void>();
  // What might be in force in each view as the page it shows came, and as its main frame's latest load started.
  private readonly marks: Map<string, number> = new Map<string, number>();
  private readonly starts: Map<string, LoadStart> = new Map<string, LoadStart>();
  private readonly mainFrames: Map<string, string> = new Map<string, string>();
  // The views whose page nobody could name as they were followed, until one shows.
  private readonly unread: Set<string> = new Set<string>();
  private readonly changed: Set<string> = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private isOn: boolean = false;
  private hasScriptlets: boolean = false;
  private sites: SiteList = SiteList.read("");

  public constructor(webViews: IRuntimeWebViews, settings: IModuleSettings, readEngine: () => AdBlockEngine | null, tracking: TrackingProtection,
    publish: (blocking: PageBlocking) => void) {
    this.webViews = webViews;
    this.settings = settings;
    this.readEngine = readEngine;
    this.tracking = tracking;
    this.publish = publish;
    this.readSettings();
  }

  public get isBlocking(): boolean {
    return this.isOn;
  }

  public get runsScriptlets(): boolean {
    return this.hasScriptlets;
  }

  public judge(request: WebViewRequest): WebViewVerdict {
    if (request.isPopUp)
      return this.judgePopUp(request);
    const engine: AdBlockEngine | null = this.readEngine();
    if (Object.isNull(engine) || !this.readPageUrls(request).every(t => this.stateOf(t) === BlockingState.On && engine.blocks(request.url, request.resourceType, AdBlocker.sourceOf(request, t))))
      return WebViewVerdict.Allow;
    for (const page of this.findPages(request))
      page.add(new URL(request.url).hostname);
    this.tellSoon(request.viewId);
    return WebViewVerdict.Block;
  }

  public injectAsync(document: WebViewDocument): Promise<WebViewInjection | null> {
    if (document.isPopUp)
      return Promise.resolve(this.blocksInPopUp(document.viewId, document.url) ? this.readEngine()?.injectionFor(document.url, this.hasScriptlets) ?? null : null);
    this.follow(document.viewId);
    this.loads.set(document.viewId, new BlockedPage(document.url));
    const profileKey: string | undefined = this.findView(document.viewId)?.profileKey;
    // Tries again what the main process didn't take, for the pages after this one.
    if (!Object.isUndefined(profileKey))
      void this.tracking.applyAsync(profileKey);
    return Promise.resolve(this.stateOf(document.url) === BlockingState.On ? this.readEngine()?.injectionFor(document.url, this.hasScriptlets) ?? null : null);
  }

  public readSettings(): void {
    this.isOn = this.settings.read(Resources.blockAdsSetting) === true;
    this.hasScriptlets = this.settings.read(Resources.runScriptletsSetting) === true;
    this.sites = SiteList.read(String(this.settings.read(Resources.unblockedSitesSetting)));
    this.tellAll();
  }

  public tellAll(): void {
    for (const view of new Set<string>([...this.pages.keys(), ...this.unread]))
      this.tellSoon(view);
  }

  // Follows the view's loads from here on.
  public follow(viewId: string): void {
    if (this.stops.has(viewId))
      return;
    this.stops.set(viewId, this.webViews.relay.onProtocolEvent(viewId, t => {
      this.noteStart(viewId, t);
      this.notePage(viewId, t);
    }));
    this.markShown(viewId);
  }

  // Takes the page a view showed before it was followed, as after a restart of the runtime part: nothing says how that was loaded.
  // Without an address nobody knows whether it shows one, which counts as a page that has to load again.
  public meet(viewId: string, url: string | null): void {
    if (!this.stops.has(viewId) || this.pages.has(viewId))
      return;
    if (Object.isNull(url))
      this.unread.add(viewId);
    else if (Object.isNull(SiteList.siteOf(url)))
      return;
    else
      this.pages.set(viewId, new BlockedPage(url));
    this.tellSoon(viewId);
  }

  public read(instance: string): PageBlocking {
    return this.describe(instance, this.webViews.list().find(t => t.pane.instance === instance) ?? null);
  }

  public forget(viewId: string): void {
    this.stops.get(viewId)?.();
    this.stops.delete(viewId);
    this.loads.delete(viewId);
    this.pages.delete(viewId);
    this.marks.delete(viewId);
    this.starts.delete(viewId);
    this.mainFrames.delete(viewId);
    this.unread.delete(viewId);
    this.changed.delete(viewId);
  }

  public [Symbol.dispose](): void {
    if (!Object.isNull(this.timer))
      clearTimeout(this.timer);
    this.timer = null;
    for (const stop of this.stops.values())
      stop();
    this.stops.clear();
    this.pages.clear();
    this.marks.clear();
    this.starts.clear();
    this.mainFrames.clear();
    this.unread.clear();
  }

  // A page gets its privacy as its load is asked for, which can be long before it shows. Until a commit names the main frame, any frame's load counts.
  private noteStart(viewId: string, event: WebViewProtocolEvent): void {
    const view: WebViewInfo | null = this.findView(viewId);
    if (!Object.isNull(view) && NavigationEvents.isDocumentStart(event, this.mainFrames.get(viewId) ?? String(event.params[Resources.frameIdField])))
      this.starts.set(viewId, new LoadStart(event.params[Resources.loaderIdField], this.tracking.markOf(view.profileKey)));
  }

  private markShown(viewId: string): void {
    const view: WebViewInfo | null = this.findView(viewId);
    if (!Object.isNull(view))
      this.marks.set(viewId, this.tracking.markOf(view.profileKey));
  }

  // A pop-up has a page of its own and no shield, so what it blocks counts nowhere. A request whose page the engine can't name goes through,
  // since no event says which page a pop-up shows.
  private judgePopUp(request: WebViewRequest): WebViewVerdict {
    const isBlocked: boolean = request.pageOrigin !== Resources.opaqueOrigin && this.blocksInPopUp(request.viewId, request.pageOrigin) &&
      this.readEngine()?.blocks(request.url, request.resourceType, AdBlocker.sourceOf(request, request.pageOrigin)) === true;
    return isBlocked ? WebViewVerdict.Block : WebViewVerdict.Allow;
  }

  // The shield of the tab that opened a pop-up is the person's only switch for it, so blocking is off there when it is off for either page.
  private blocksInPopUp(viewId: string, url: string): boolean {
    return this.stateOf(url) === BlockingState.On && this.stateOf(this.pages.get(viewId)?.url ?? "") === BlockingState.On;
  }

  private notePage(viewId: string, event: WebViewProtocolEvent): void {
    const frame: JsonValue | undefined = event.params[Resources.frameField];
    const mainFrame: string | null = NavigationEvents.mainCommitOf(event);
    if (Object.isNull(mainFrame) || !JsonShapes.isObject(frame))
      return;
    this.mainFrames.set(viewId, mainFrame);
    const url: JsonValue | undefined = frame[Resources.unreachableUrlField] ?? frame[Resources.urlField];
    if (!Object.isString(url))
      return;
    const load: BlockedPage | undefined = this.loads.get(viewId);
    this.loads.delete(viewId);
    const page: BlockedPage = !Object.isUndefined(load) && AdBlocker.withoutFragment(load.url) === url ? load : new BlockedPage(url);
    page.isTrackingStopped = this.readProtection(viewId, url, frame[Resources.loaderIdField]);
    this.pages.set(viewId, page);
    this.unread.delete(viewId);
    this.tellSoon(viewId);
  }

  // Goes by the load's start, or by the last page's, which is never later, when another load started since or nothing said that this one did.
  private readProtection(viewId: string, url: string, load: JsonValue | undefined): boolean | null {
    const view: WebViewInfo | null = this.findView(viewId);
    const start: LoadStart | undefined = this.starts.get(viewId);
    const mark: number | undefined = !Object.isUndefined(start) && start.load === load ? start.mark : this.marks.get(viewId);
    this.starts.delete(viewId);
    this.markShown(viewId);
    return Object.isNull(view) || Object.isUndefined(mark) ? null : this.tracking.stops(view.profileKey, url, mark);
  }

  private findView(viewId: string): WebViewInfo | null {
    return this.webViews.list().find(t => t.id === viewId) ?? null;
  }

  // The page a request belongs to: one the engine can't name yet is the shown page's or the loading one's, so it is blocked only where both would be.
  private readPageUrls(request: WebViewRequest): readonly string[] {
    if (request.pageOrigin !== Resources.opaqueOrigin)
      return [request.pageOrigin];
    const known: readonly BlockedPage[] = this.listPages(request.viewId);
    return known.length === 0 ? [""] : known.map(t => t.url);
  }

  // The pages that count a blocked request: the loading page counts its site's requests too, since the first ones can come before the engine's word that it shows.
  private findPages(request: WebViewRequest): readonly BlockedPage[] {
    const known: readonly BlockedPage[] = this.listPages(request.viewId);
    const own: readonly BlockedPage[] = known.filter(t => new URL(t.url).origin === request.pageOrigin);
    return own.length === 0 ? known.slice(0, 1) : own;
  }

  // The page the view shows, then the one that loads, as far as it has them.
  private listPages(viewId: string): readonly BlockedPage[] {
    return [this.pages.get(viewId), this.loads.get(viewId)].filter(t => !Object.isUndefined(t));
  }

  private static sourceOf(request: WebViewRequest, pageUrl: string): string {
    return Object.isNull(request.frameOrigin) || request.frameOrigin === Resources.opaqueOrigin ? pageUrl : request.frameOrigin;
  }

  private static withoutFragment(url: string): string {
    return url.split("#", 1).join("");
  }

  private stateOf(url: string): BlockingState {
    if (!this.isOn)
      return BlockingState.Off;
    if (this.sites.matches(url))
      return BlockingState.SiteOff;
    return Object.isNull(this.readEngine()) ? BlockingState.NoLists : BlockingState.On;
  }

  private describe(instance: string, view: WebViewInfo | null): PageBlocking {
    const page: BlockedPage | undefined = Object.isNull(view) ? undefined : this.pages.get(view.id);
    const url: string = page?.url ?? "";
    return new PageBlocking(instance, this.stateOf(url), page?.count ?? 0, page?.listHosts() ?? [], this.tracking.stateOf(url),
      !Object.isNull(view) && this.unread.has(view.id) || this.isTrackingPending(page));
  }

  private isTrackingPending(page: BlockedPage | undefined): boolean {
    return !Object.isUndefined(page) && this.tracking.isPending(page.url, page.isTrackingStopped);
  }

  // A page can have hundreds of requests blocked in a moment, so the windows hear of them a few times a second at most.
  private tellSoon(viewId: string): void {
    this.changed.add(viewId);
    this.timer ??= setTimeout(() => this.tell(), Resources.blockingEventMilliseconds);
  }

  private tell(): void {
    this.timer = null;
    for (const view of this.webViews.list()) {
      if (this.changed.has(view.id) && !Object.isNull(view.pane.instance) && (this.pages.has(view.id) || this.unread.has(view.id)))
        this.publish(this.describe(view.pane.instance, view));
    }
    this.changed.clear();
  }
}
