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
  // The views that were open before this blocker was, as after a restart of the runtime part, until each shows its next page: nothing says how their pages were loaded.
  private readonly unseen: Set<string>;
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
    this.unseen = new Set(webViews.list().map(t => t.id));
    this.readSettings();
  }

  public get isBlocking(): boolean {
    return this.isOn;
  }

  public judge(request: WebViewRequest): WebViewVerdict {
    const engine: AdBlockEngine | null = this.readEngine();
    if (Object.isNull(engine) || !this.readPageUrls(request).every(t => this.stateOf(t) === BlockingState.On && engine.blocks(request.url, request.resourceType, AdBlocker.sourceOf(request, t))))
      return WebViewVerdict.Allow;
    for (const page of this.findPages(request))
      page.add(new URL(request.url).hostname);
    this.tellSoon(request.viewId);
    return WebViewVerdict.Block;
  }

  public injectAsync(document: WebViewDocument): Promise<WebViewInjection | null> {
    this.follow(document.viewId);
    const profileKey: string | undefined = this.findView(document.viewId)?.profileKey;
    this.loads.set(document.viewId, this.startPage(document.viewId, document.url));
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
    for (const view of [...this.pages.keys(), ...this.unseen])
      this.tellSoon(view);
  }

  public read(instance: string): PageBlocking {
    return this.describe(instance, this.webViews.list().find(t => t.pane.instance === instance) ?? null);
  }

  public forget(viewId: string): void {
    this.stops.get(viewId)?.();
    this.stops.delete(viewId);
    this.loads.delete(viewId);
    this.pages.delete(viewId);
    this.unseen.delete(viewId);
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
    this.unseen.clear();
  }

  private follow(viewId: string): void {
    if (!this.stops.has(viewId))
      this.stops.set(viewId, this.webViews.relay.onProtocolEvent(viewId, t => this.notePage(viewId, t)));
  }

  private notePage(viewId: string, event: WebViewProtocolEvent): void {
    const frame: JsonValue | undefined = event.params[Resources.frameField];
    if (Object.isNull(NavigationEvents.mainCommitOf(event)) || !JsonShapes.isObject(frame))
      return;
    const url: JsonValue | undefined = frame[Resources.unreachableUrlField] ?? frame[Resources.urlField];
    if (!Object.isString(url))
      return;
    const load: BlockedPage | undefined = this.loads.get(viewId);
    this.loads.delete(viewId);
    this.pages.set(viewId, !Object.isUndefined(load) && AdBlocker.withoutFragment(load.url) === url ? load : this.startPage(viewId, url));
    this.unseen.delete(viewId);
    this.tellSoon(viewId);
  }

  private startPage(viewId: string, url: string): BlockedPage {
    const view: WebViewInfo | null = this.findView(viewId);
    return new BlockedPage(url, Object.isNull(view) ? null : this.tracking.stops(view.profileKey, url));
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
    return new PageBlocking(instance, this.stateOf(url), page?.count ?? 0, page?.listHosts() ?? [], this.tracking.stateOf(url), this.isTrackingPending(view, page));
  }

  private isTrackingPending(view: WebViewInfo | null, page: BlockedPage | undefined): boolean {
    if (Object.isNull(view) || Object.isUndefined(page) && !this.unseen.has(view.id))
      return false;
    return this.tracking.isPending(page?.url ?? "", page?.isTrackingStopped ?? null);
  }

  // A page can have hundreds of requests blocked in a moment, so the windows hear of them a few times a second at most.
  private tellSoon(viewId: string): void {
    this.changed.add(viewId);
    this.timer ??= setTimeout(() => this.tell(), Resources.blockingEventMilliseconds);
  }

  private tell(): void {
    this.timer = null;
    for (const view of this.webViews.list()) {
      if (this.changed.has(view.id) && !Object.isNull(view.pane.instance) && (this.pages.has(view.id) || this.unseen.has(view.id)))
        this.publish(this.describe(view.pane.instance, view));
    }
    this.changed.clear();
  }
}
