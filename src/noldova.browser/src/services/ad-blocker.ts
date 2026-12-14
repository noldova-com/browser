/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState, PageBlocking, SiteList } from "@noldova/browser.protocol";
import { type WebViewDocument, type WebViewInjection, type WebViewRequest, WebViewVerdict } from "@noldova/desktop.protocol";
import type { IModuleSettings, IRuntimeWebViews, IWebViewFilter } from "@noldova/desktop.runtime";

import { BlockedPage } from "../models/blocked-page.ts";
import { Resources } from "../resources.ts";
import type { AdBlockEngine } from "./ad-block-engine.ts";

export class AdBlocker implements IWebViewFilter, Disposable {
  private readonly webViews: IRuntimeWebViews;
  private readonly settings: IModuleSettings;
  private readonly readEngine: () => AdBlockEngine | null;
  private readonly publish: (blocking: PageBlocking) => void;
  private readonly pages: Map<string, BlockedPage> = new Map<string, BlockedPage>();
  private readonly changed: Set<string> = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private isOn: boolean = false;
  private hasScriptlets: boolean = false;
  private sites: SiteList = SiteList.read("");

  public constructor(webViews: IRuntimeWebViews, settings: IModuleSettings, readEngine: () => AdBlockEngine | null, publish: (blocking: PageBlocking) => void) {
    this.webViews = webViews;
    this.settings = settings;
    this.readEngine = readEngine;
    this.publish = publish;
    this.readSettings();
  }

  public get isBlocking(): boolean {
    return this.isOn;
  }

  public judge(request: WebViewRequest): WebViewVerdict {
    const page: BlockedPage | undefined = this.pages.get(request.viewId);
    const pageUrl: string = request.pageOrigin === Resources.opaqueOrigin ? page?.url ?? "" : request.pageOrigin;
    const engine: AdBlockEngine | null = this.readEngine();
    if (Object.isNull(engine) || this.stateOf(pageUrl) !== BlockingState.On)
      return WebViewVerdict.Allow;
    const { frameOrigin } = request;
    if (!engine.blocks(request.url, request.resourceType, Object.isNull(frameOrigin) || frameOrigin === Resources.opaqueOrigin ? pageUrl : frameOrigin))
      return WebViewVerdict.Allow;
    if (!Object.isUndefined(page)) {
      page.add(new URL(request.url).hostname);
      this.tellSoon(request.viewId);
    }
    return WebViewVerdict.Block;
  }

  public injectAsync(document: WebViewDocument): Promise<WebViewInjection | null> {
    this.pages.set(document.viewId, new BlockedPage(document.url));
    this.tellSoon(document.viewId);
    return Promise.resolve(this.stateOf(document.url) === BlockingState.On ? this.readEngine()?.injectionFor(document.url, this.hasScriptlets) ?? null : null);
  }

  public readSettings(): void {
    this.isOn = this.settings.read(Resources.blockAdsSetting) === true;
    this.hasScriptlets = this.settings.read(Resources.runScriptletsSetting) === true;
    this.sites = SiteList.read(String(this.settings.read(Resources.unblockedSitesSetting)));
    this.tellAll();
  }

  public tellAll(): void {
    for (const view of this.pages.keys())
      this.tellSoon(view);
  }

  public read(instance: string): PageBlocking {
    const view: string | undefined = this.webViews.list().find(t => t.pane.instance === instance)?.id;
    return this.describe(instance, Object.isUndefined(view) ? null : this.pages.get(view) ?? null);
  }

  public forget(viewId: string): void {
    this.pages.delete(viewId);
    this.changed.delete(viewId);
  }

  public [Symbol.dispose](): void {
    if (!Object.isNull(this.timer))
      clearTimeout(this.timer);
    this.timer = null;
  }

  private stateOf(url: string): BlockingState {
    if (!this.isOn)
      return BlockingState.Off;
    if (this.sites.matches(url))
      return BlockingState.SiteOff;
    return Object.isNull(this.readEngine()) ? BlockingState.NoLists : BlockingState.On;
  }

  private describe(instance: string, page: BlockedPage | null): PageBlocking {
    return new PageBlocking(instance, this.stateOf(page?.url ?? ""), page?.count ?? 0, page?.listHosts() ?? []);
  }

  // A page can have hundreds of requests blocked in a moment, so the windows hear of them a few times a second at most.
  private tellSoon(viewId: string): void {
    this.changed.add(viewId);
    this.timer ??= setTimeout(() => this.tell(), Resources.blockingEventMilliseconds);
  }

  private tell(): void {
    this.timer = null;
    for (const view of this.webViews.list()) {
      const page: BlockedPage | undefined = this.pages.get(view.id);
      if (!Object.isUndefined(page) && this.changed.has(view.id) && !Object.isNull(view.pane.instance))
        this.publish(this.describe(view.pane.instance, page));
    }
    this.changed.clear();
  }
}
