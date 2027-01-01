/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { BrowserMethods, SiteList, SiteListingRequest, SiteZooms, ZoomRequest } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { UnansweredCallException } from "@noldova/desktop.protocol/testing";
import { type CommandContribution, type DocumentContribution, type IDocumentMarker, type IDocumentUpdate, type IKeptTabGroup, type IWindowPartContext, type LinkPlace,
  MenuRowContribution, StatusBarItem } from "@noldova/desktop.window";
import { FakeWindowPartContext, type FakeWindowWebViews } from "@noldova/desktop.window/testing";
import { vi } from "vitest";

import { Resources } from "../../src/resources.ts";
import { FakeWebViews } from "./fake-web-views.fixture.ts";

export class OpenedDocument {
  public readonly name: string;
  public readonly instance: string;
  public readonly title: string;
  public readonly after: string | null;
  public readonly marker: IDocumentMarker | null;
  public readonly activate: boolean | undefined;
  public readonly imageGlyph: string | undefined;

  public constructor(name: string, instance: string, title: string, after: string | null, marker: IDocumentMarker | null, activate: boolean | undefined,
    imageGlyph: string | undefined) {
    this.name = name;
    this.instance = instance;
    this.title = title;
    this.after = after;
    this.marker = marker;
    this.activate = activate;
    this.imageGlyph = imageGlyph;
  }
}

export class TitleUpdate {
  public readonly instance: string;
  public readonly update: IDocumentUpdate;

  public constructor(instance: string, update: IDocumentUpdate) {
    this.instance = instance;
    this.update = update;
  }
}

export class WindowRequest {
  public readonly method: string;
  public readonly parameters: JsonValue;

  public constructor(method: string, parameters: JsonValue) {
    this.method = method;
    this.parameters = parameters;
  }
}

export class WindowContext extends FakeWindowPartContext {
  public static directTab(instance: string, generation: number = 1): JsonValue {
    return { version: 1, epoch: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", revision: generation, tabs: [{ instance, generation, recipient: null }] };
  }

  public static readonly appName: string = "Fixture App";
  private static readonly declaredMethods: ReadonlySet<string> = new Set<string>([
    "browser.allowTypedAddress", "browser.passTypedRedirect", "browser.endTypedRedirects", "browser.readyPage", "browser.prepareBrowserLink", "browser.openFromPage", "browser.rememberPage",
    "browser.readPage", "browser.forgetPage", "browser.clearBrowsingData", "browser.sayNotCleared", "browser.readAppName", "browser.stopPage", "browser.readActivities",
    "browser.claimPage", "browser.holdPages", "browser.putAwayPages", "browser.letGoPage", "browser.leavePage", "browser.sharePage", "browser.stopSharing", "browser.readShares", "browser.readListedPages", "browser.resumePage",
    "browser.readTargetShares", "browser.sharePageWithTarget", "browser.stopTargetShare", "browser.readBlocking",
    "browser.readFilterLists", "browser.updateFilterLists", "browser.suggest", "browser.openSearch", "browser.readTypedSites",
    "browser.readHistory", "browser.suggestVisits", "browser.removeVisit", "browser.removeSiteVisits", "browser.clearHistory", "browser.settleRemovals",
    "browser.readSiteZooms", "browser.rememberZoom", "browser.listSite",
    "browser.readBookmarks", "browser.addBookmark", "browser.addBookmarkFolder", "browser.editBookmark", "browser.moveBookmark", "browser.removeBookmark", "browser.readClosedPages", "browser.reopenClosedPage", "browser.keepLastPage", "browser.reopenLastPage",
    "browser.readTabGroups", "browser.keepTabGroup", "browser.reopenTabGroup", "browser.finishTabGroup", "browser.openTabGroupPage", "browser.deleteTabGroup", "browser.restoreTabGroup"
  ]);
  private static readonly declaredDocuments: ReadonlySet<string> = new Set<string>(["browser.page", "browser.history", "browser.bookmarks"]);
  private static readonly declaredCommands: ReadonlySet<string> = new Set<string>([
    "browser.openPage", "browser.closePage", "browser.newPage", "browser.shareTab", "browser.stopSharingTab", "browser.search", "browser.showHistory", "browser.showBookmarks", "browser.reopenClosedTab", "browser.duplicateTab",
    "browser.deleteSiteData", "browser.makeDefault", "browser.openInTab", "browser.openPicture", "browser.openOutside", "browser.goBack", "browser.goForward", "browser.reload", "browser.findOnPage", "browser.putTabToSleep", "browser.newPageInGroup"
  ]);
  private static readonly declaredMenuPlaces: ReadonlySet<string> = new Set<string>(["browser.pageTabRow"]);
  private static readonly declaredMenuGroups: ReadonlySet<string> = new Set<string>(["browser.pageLink", "browser.pagePicture", "browser.pageSearch", "browser.pageGo"]);
  private static readonly declaredStatusBarItems: ReadonlySet<string> = new Set<string>(["browser.agentPages"]);
  private static readonly requestAnswers: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>([
    ["browser.readAppName", WindowContext.appName],
    ["browser.claimPage", { agentName: null, isClaimed: true, isHere: false, record: null }],
    ["browser.holdPages", { agents: [], refused: [] }],
    ["browser.putAwayPages", { instances: [], isStart: true }],
    ["browser.readActivities", []],
    ["browser.readPage", null],
    ["browser.endTypedRedirects", null],
    ["browser.readyPage", null],
    ["browser.prepareBrowserLink", { kind: "Allowed", origin: "https://example.com" }],
    ["browser.openFromPage", false],
    ["browser.rememberPage", null],
    ["browser.forgetPage", null],
    ["browser.clearBrowsingData", null],
    ["browser.sayNotCleared", null],
    ["browser.stopPage", null],
    ["browser.letGoPage", null],
    ["browser.leavePage", null],
    ["browser.readTargetShares", { version: 1, epoch: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", revision: 0, tabs: [] }],
    ["browser.sharePageWithTarget", null],
    ["browser.stopTargetShare", { outcome: "stopped", revision: 2 }],
    ["browser.readShares", { shares: [] }],
    ["browser.readListedPages", { held: [], opened: [], asking: [] }],
    ["browser.resumePage", null],
    ["browser.sharePage", null],
    ["browser.stopSharing", null],
    ["browser.readBlocking", { instance: "0f8fad5b-d9cb-469f-a165-70867728950e", state: "Off", count: 0, hosts: [], tracking: "Off", isTrackingPending: false }],
    ["browser.readFilterLists", { titles: ["EasyList"], updatedAt: null, isUpdating: false, hasFailed: false, lacksScriptlets: false }],
    ["browser.suggest", { phrases: [] }],
    ["browser.openSearch", { url: "https://duckduckgo.com/?q=words", opensTab: false }],
    ["browser.readTypedSites", { hosts: [] }],
    ["browser.readHistory", { visits: [], icons: [], hasMore: false }],
    ["browser.suggestVisits", { visits: [], icons: [], hasMore: false }],
    ["browser.removeVisit", null],
    ["browser.removeSiteVisits", null],
    ["browser.clearHistory", null],
    ["browser.settleRemovals", true],
    ["browser.readBookmarks", { bookmarks: [], icons: [] }],
    ["browser.addBookmark", null],
    ["browser.addBookmarkFolder", null],
    ["browser.editBookmark", true],
    ["browser.moveBookmark", true],
    ["browser.removeBookmark", true],
    ["browser.readClosedPages", { pages: [] }],
    ["browser.reopenClosedPage", null],
    ["browser.readTabGroups", { groups: [], restorable: [] }],
    ["browser.keepTabGroup", null],
    ["browser.reopenTabGroup", null],
    ["browser.finishTabGroup", null],
    ["browser.openTabGroupPage", null],
    ["browser.deleteTabGroup", true],
    ["browser.restoreTabGroup", true],
    ["browser.keepLastPage", null],
    ["browser.reopenLastPage", null],
    ["browser.updateFilterLists", { titles: ["EasyList"], updatedAt: 5, isUpdating: false, hasFailed: false, lacksScriptlets: false }]
  ]);
  private static readonly settingDefaults: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>([
    ["browser.linkClick", "InApp"],
    ["browser.linkMiddleClick", "Modified"],
    ["browser.systemSites", ""],
    ["browser.agentTools", true],
    ["browser.localSites", ""],
    ["browser.popupSites", ""],
    ["browser.askWhereToSave", false],
    ["browser.unblockedSites", ""],
    ["browser.trackingSites", ""],
    ["browser.searchEngine", "DuckDuckGo"],
    ["browser.searchSuggestions", false],
    ["browser.saveHistory", true],
    ["browser.newTabPage", true],
    ["browser.startTabs", "LastTabs"],
    ["browser.startPage", ""],
    ["browser.lastTab", "NoTab"],
    ["browser.tabSleep", true],
    ["browser.sleepAfter", "60"],
    ["browser.awakeSites", ""],
    ["browser.pageZoom", "100"]
  ]);
  public override readonly webViews: FakeWindowWebViews;
  public readonly views: FakeWebViews = new FakeWebViews();
  public readonly documents: DocumentContribution[] = [];
  public readonly commands: CommandContribution[] = [];
  public readonly statusBarItems: StatusBarItem[] = [];
  public readonly opened: OpenedDocument[] = [];
  public readonly prepared: string[] = [];
  public readonly closed: string[] = [];
  public readonly openedGroups: IKeptTabGroup[] = [];
  public readonly titles: TitleUpdate[] = [];
  public readonly requests: WindowRequest[] = [];
  public readonly logs: string[] = [];
  public readonly links: string[] = [];
  public readonly linkPlaces: (LinkPlace | undefined)[] = [];
  public readonly settings: Map<string, JsonValue> = new Map<string, JsonValue>();
  public openDocuments: readonly string[] | null | Error = [];
  public readonly openLists: Map<string, readonly string[]> = new Map<string, readonly string[]>();
  // The zooms the runtime part keeps, whatever the workspace.
  public readonly siteZooms: Map<string, number> = new Map<string, number>();
  public settingFailure: Error | null = null;
  public answerRequest: (method: string, parameters: JsonValue) => Promise<JsonValue> = (method, parameters) => this.answerDeclared(method, parameters);
  public inAppBrowser: Parameters<IWindowPartContext["registerInAppBrowser"]>[0] | null = null;
  public readonly menuGroups: Map<string, (context: JsonObject) => readonly MenuRowContribution[]> = new Map<string, (context: JsonObject) => readonly MenuRowContribution[]>();
  public readonly settingChecks: Map<string, (value: string) => string | null> = new Map<string, (value: string) => string | null>();

  private readonly away: Set<string> = new Set<string>();

  public constructor() {
    super();
    this.webViews = this.views.webViews;
    this.answer("isBrowserApp", false);
    this.answer("documentGroupOf", (_name, instance) => signal(this.away.has(instance) ? null : "1"));
    this.answer("registerDocument", t => {
      WindowContext.requireDeclared(t.name, WindowContext.declaredDocuments, this.documents);
      if (!Object.isNull(t.tabRowPlace) && !WindowContext.declaredMenuPlaces.has(t.tabRowPlace))
        throw new UnansweredCallException(t.tabRowPlace);
      this.documents.push(t);
    });
    this.answer("registerCommand", t => {
      WindowContext.requireDeclared(t.name, WindowContext.declaredCommands, this.commands);
      this.commands.push(t);
    });
    this.answer("registerStatusBarItem", t => {
      WindowContext.requireDeclared(t.name, WindowContext.declaredStatusBarItems, this.statusBarItems);
      const item: StatusBarItem = new StatusBarItem(t, state => {
        if (!Object.isNull(state.command) && !WindowContext.declaredCommands.has(state.command))
          throw new UnansweredCallException(state.command);
      });
      this.statusBarItems.push(item);
      return item;
    });
    this.answer("openDocument", (name, instance, title, options) =>
      void this.opened.push(new OpenedDocument(name, instance, title, options?.after ?? null, options?.marker ?? null, options?.activate,
        options?.imageGlyph)));
    this.answer("prepareDocument", (_name, instance) => void this.prepared.push(instance));
    this.answer("openTabGroup", (_name, group) => void this.openedGroups.push(group));
    this.answer("closeDocument", (_name, instance) => void this.closed.push(instance));
    this.answer("updateDocument", (_name, instance, update) => void this.titles.push(new TitleUpdate(instance, update)));
    this.answer("listOpenDocumentsAsync", name => name !== Resources.pageDocument ? Promise.resolve(this.openLists.get(name) ?? []) : this.openDocuments instanceof Error ? Promise.reject(this.openDocuments) : Promise.resolve(this.openDocuments));
    this.answer("log", t => void this.logs.push(t));
    this.answer("openLinkAsync", (t, options) => {
      this.links.push(t);
      this.linkPlaces.push(options?.place);
      return Promise.resolve();
    });
    this.answer("requestAsync", (method, parameters) => {
      this.requests.push(new WindowRequest(method, parameters));
      return WindowContext.declaredMethods.has(method) ? this.answerRequest(method, parameters) : Promise.reject(new UnansweredCallException(method));
    });
    this.answer("readSetting", t => {
      if (!WindowContext.settingDefaults.has(t))
        throw new UnansweredCallException(t);
      return this.settings.has(t) ? this.settings.get(t) : WindowContext.settingDefaults.get(t);
    });
    const context: FakeWindowPartContext = this;
    const registerInAppBrowser: IWindowPartContext["registerInAppBrowser"] = this.registerInAppBrowser;
    vi.spyOn(context, "registerInAppBrowser").mockImplementation(browser => {
      this.inAppBrowser = browser;
      const release: () => void = registerInAppBrowser(browser);
      return () => {
        if (this.inAppBrowser === browser)
          this.inAppBrowser = null;
        release();
      };
    });
    const provideSettingCheck: IWindowPartContext["provideSettingCheck"] = this.provideSettingCheck;
    vi.spyOn(context, "provideSettingCheck").mockImplementation((setting, check) => {
      this.settingChecks.set(setting, check);
      const release: () => void = provideSettingCheck(setting, check);
      return () => {
        this.settingChecks.delete(setting);
        release();
      };
    });
    const provideMenuGroup: IWindowPartContext["provideMenuGroup"] = this.provideMenuGroup;
    vi.spyOn(context, "provideMenuGroup").mockImplementation((group, provider) => {
      if (!WindowContext.declaredMenuGroups.has(group))
        throw new UnansweredCallException(group);
      this.menuGroups.set(group, context => provider(context).filter(t => t instanceof MenuRowContribution));
      return provideMenuGroup(group, provider);
    });
    this.beStrict();
    this.allow("markWorking", "onDocumentClosed", "onDocumentLeaving", "onEvent", "onSettingChanged", "onTabGroupClosing", "provideMenuGroup", "provideSettingCheck", "registerInAppBrowser", "registerSettingsPage", "setSettingNote", "setSettingsRows");
  }

  public get row(): string[] {
    const row: OpenedDocument[] = [];
    for (const opened of this.opened.filter((t, i) => this.opened.findIndex(u => u.instance === t.instance) === i)) {
      const index: number = row.findIndex(t => t.instance === opened.after);
      row.splice(index < 0 ? row.length : index + 1, 0, opened);
    }
    return row.map(t => t.title);
  }

  public get working(): readonly string[] {
    return this.activeCallsOf("markWorking").map(([, instance]) => String(instance));
  }

  public listenersOf(event: string): number {
    return this.activeCallsOf("onEvent").filter(([name]) => name === event).length;
  }

  public get closeListenerCount(): number {
    return this.activeCallsOf("onDocumentClosed").length;
  }

  public closeByPerson(instance: string, name: string = Resources.pageDocument): void {
    const before: number = this.errors.length;
    this.raiseDocumentClosed(name, instance);
    const thrown: readonly unknown[] = this.errors.slice(before);
    if (thrown.length > 0)
      throw new AggregateError(thrown, `A listener threw when the person closed ${instance}.`);
  }

  // Asks the part about a page's tab as the person moves it to another window, before the tab goes.
  public async leaveAsync(instance: string): Promise<void> {
    await Promise.all(this.activeCallsOf("onDocumentLeaving").map(([, listener]) => Object.isFunction(listener) ? listener(instance) : null));
  }

  // The tab is in the other window now, so no group here holds it.
  public takeAway(instance: string): void {
    this.away.add(instance);
  }

  public bringBack(instance: string): void {
    this.away.delete(instance);
  }

  public emit(name: string, payload: JsonValue): void {
    this.raiseEvent(name, payload);
  }

  private static requireDeclared(name: string, declared: ReadonlySet<string>,
    registered: readonly (DocumentContribution | CommandContribution | StatusBarItem)[]): void {
    if (!declared.has(name) || registered.some(t => t.name === name))
      throw new UnansweredCallException(name);
  }

  private answerDeclared(method: string, parameters: JsonValue): Promise<JsonValue> {
    if (method === BrowserMethods.readSiteZooms)
      return Promise.resolve(new SiteZooms(this.siteZooms).toJson());
    if (method === BrowserMethods.rememberZoom) {
      const { host, zoom }: ZoomRequest = ZoomRequest.fromJson(parameters);
      if (Object.isNull(zoom))
        this.siteZooms.delete(host);
      else
        this.siteZooms.set(host, zoom);
      return Promise.resolve(null);
    }
    if (method === BrowserMethods.listSite) {
      if (!Object.isNull(this.settingFailure))
        return Promise.reject(this.settingFailure);
      const { setting, host, isListed }: SiteListingRequest = SiteListingRequest.fromJson(parameters);
      // Noldova Desktop gives the runtime part a setting's default in place of a value of another kind.
      const stored: JsonValue | undefined = this.settings.get(setting);
      const text: string = Object.isString(stored) ? stored : "";
      this.settings.set(setting, isListed ? SiteList.append(text, host) : SiteList.remove(text, `https://${host}`));
      return Promise.resolve(null);
    }
    const answer: JsonValue | undefined = WindowContext.requestAnswers.get(method);
    return Object.isUndefined(answer) ? Promise.reject(new UnansweredCallException(method)) : Promise.resolve(answer);
  }
}
