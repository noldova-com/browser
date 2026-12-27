/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IRuntimeWebViews, WebViewProtocolEvent } from "@noldova/desktop.runtime";

import { TabOpener } from "../enums/tab-opener.ts";
import type { FrameFacts } from "../models/frame-facts.ts";
import { Visit } from "../models/visit.ts";
import { VisitQuota } from "../models/visit-quota.ts";
import { VisitStart } from "../models/visit-start.ts";
import type { WaitingMove } from "../models/waiting-move.ts";
import { WatchedTab } from "../models/watched-tab.ts";
import { Resources } from "../resources.ts";
import type { JsonValue } from "../types/json-value.ts";
import type { History } from "./history.ts";
import { JsonShapes } from "./json-shapes.ts";
import { NavigationEvents } from "./navigation-events.ts";
import type { WorkspaceOrigins } from "./workspace-origins.ts";

// Tells the history which pages the person visits in their own tabs. A page counts only when its tab was open to any website, so no agent
// acted there, both as its load began and as the page came, and no agent began to act in between. So a load that an agent started never
// counts, also when the person takes the tab over before it ends. A title, an icon or a move within the page passes the same check.
// A visit is the person's own only when something says that they chose its address: they typed it, picked its row, pressed its link, or opened
// the tab at it. Any other is a page's, also when no page was seen to ask, since the engine doesn't tell of a frame that sends the whole tab on.
export class VisitWatch implements Disposable {
  private readonly webViews: IRuntimeWebViews;
  private readonly origins: WorkspaceOrigins;
  private readonly history: History;
  private readonly readFrame: (viewId: string) => string | null;
  private readonly tellShown: (instance: string) => void;
  private readonly tabs: Map<string, WatchedTab> = new Map<string, WatchedTab>();
  private readonly stops: Map<string, () => void> = new Map<string, () => void>();
  // The address each restored tab shows again first, which is no new visit.
  private readonly kept: Map<string, string> = new Map<string, string>();
  // The tabs that a page opened by itself and whose view hasn't opened yet.
  private readonly openedByPage: Set<string> = new Set<string>();
  // The address the person last chose for each tab, until its load begins.
  private readonly chosen: Map<string, string> = new Map<string, string>();
  private readonly quota: VisitQuota = new VisitQuota();

  // The last function hears of each page a tab shows, also one the history doesn't keep.
  public constructor(webViews: IRuntimeWebViews, origins: WorkspaceOrigins, history: History, readFrame: (viewId: string) => string | null, tellShown: (instance: string) => void) {
    this.webViews = webViews;
    this.origins = origins;
    this.history = history;
    this.readFrame = readFrame;
    this.tellShown = tellShown;
  }

  // Follows the view of a tab of the person's own, from its opening, or from the module's start for one that was open before.
  public follow(viewId: string, instance: string, isNew: boolean): void {
    if (this.tabs.has(viewId))
      return;
    const tab: WatchedTab = new WatchedTab(instance, isNew, this.openedByPage.delete(instance), this.kept.has(instance));
    this.tabs.set(viewId, tab);
    this.stops.set(viewId, this.webViews.relay.onProtocolEvent(viewId, (event: WebViewProtocolEvent) => this.receive(viewId, tab, event)));
  }

  // Takes the page a new view shows whose load came and went before the view told of its loads, as on a busy computer. A load that began since stays the next one.
  public meet(viewId: string, shown: FrameFacts): void {
    const tab: WatchedTab | undefined = this.tabs.get(viewId);
    if (Object.isUndefined(tab) || !tab.isNew || shown.address === Resources.blank)
      return;
    tab.frameId = shown.frameId;
    this.show(tab, Object.isNull(shown.failedUrl) ? Visit.read(shown.url, Date.now()) : null, null);
    this.kept.delete(tab.instance);
    if (Object.isNull(shown.failedUrl))
      this.endOpening(tab);
  }

  public forget(viewId: string): void {
    this.stops.get(viewId)?.();
    this.tabs.get(viewId)?.stopWaiting();
    this.stops.delete(viewId);
    this.tabs.delete(viewId);
  }

  // The tab comes back at this address. One that never showed a page opens as it would have before, so its first page is a new visit.
  public expectBack(instance: string, url: string, unseenFrom: TabOpener | null): void {
    if (Object.isNull(unseenFrom))
      this.expectKept(instance, url);
    else if (unseenFrom === TabOpener.Page)
      this.expectOpenedByPage(instance);
  }

  // Who opened a tab that has shown no page yet. Null for one that has, also before a restart.
  public unseenFrom(instance: string): TabOpener | null {
    const tab: WatchedTab | undefined = [...this.tabs.values()].find(t => t.instance === instance);
    if (this.kept.has(instance) || tab?.hasShown === true)
      return null;
    return this.openedByPage.has(instance) || tab?.isOpenedByPage === true ? TabOpener.Page : TabOpener.Person;
  }

  public expectKept(instance: string, url: string): void {
    this.kept.set(instance, url);
  }

  // The page chose the address that the tab opens at, so its site isn't the person's own until they go there themself.
  public expectOpenedByPage(instance: string): void {
    this.openedByPage.add(instance);
  }

  // The person chose the address for the tab: they typed it, picked its row, or pressed its link where the page's own load of it was refused.
  public expectChosen(instance: string, url: string): void {
    this.chosen.set(instance, url);
  }

  public forgetPage(instance: string): void {
    this.chosen.delete(instance);
    this.kept.delete(instance);
    this.openedByPage.delete(instance);
  }

  // The person pressed a link in the tab. Its load may have begun already.
  public notePress(viewId: string, address: string): void {
    const tab: WatchedTab | undefined = this.tabs.get(viewId);
    if (Object.isUndefined(tab))
      return;
    if (tab.start?.url === address)
      tab.start.isChosen = true;
    else
      tab.pressed = address;
  }

  public noteTitle(viewId: string, address: string, title: string): void {
    const tab: WatchedTab | undefined = this.tabs.get(viewId);
    const url: string | undefined = Visit.read(address, Date.now())?.url;
    if (Object.isUndefined(tab) || Object.isUndefined(url))
      return;
    tab.titledUrl = url;
    tab.title = VisitWatch.isAddress(title, address) ? "" : Visit.titleOf(title);
    if (this.isCounted(tab))
      this.nameEntry(tab);
  }

  public noteIcon(instance: string, address: string, image: string): void {
    const host: string | undefined = Visit.read(address, Date.now())?.host;
    if (!Object.isUndefined(host) && this.origins.isOpenPage(instance))
      this.history.writeIcon(host, image);
  }

  // The moves within a page that wait now. A removal by the person drops the ones that go with it, and the others go on.
  public waitingMoves(): readonly WaitingMove[] {
    return [...this.tabs.values()].flatMap(t => Object.isNull(t.waitingMove) ? [] : [t.waitingMove]);
  }

  // The person cleared the history or turned it off, so no move that still waits adds an entry.
  public dropMoves(): void {
    for (const move of this.waitingMoves())
      move.drop();
  }

  public [Symbol.dispose](): void {
    for (const viewId of [...this.tabs.keys()])
      this.forget(viewId);
  }

  private receive(viewId: string, tab: WatchedTab, event: WebViewProtocolEvent): void {
    const committed: string | null = NavigationEvents.mainCommitOf(event);
    if (!Object.isNull(committed)) {
      tab.frameId = committed;
      this.commit(tab, event);
      return;
    }
    const frameId: JsonValue | undefined = event.params[Resources.frameIdField];
    if (!Object.isString(frameId) || !this.isMainFrame(viewId, tab, frameId))
      return;
    const url: string = String(event.params[Resources.urlField]);
    if (NavigationEvents.isDocumentStart(event, frameId))
      this.begin(tab, url, String(event.params[Resources.navigationTypeField]));
    else if (event.method === Resources.frameStartedNavigatingEvent)
      tab.isSteppingInDocument = event.params[Resources.navigationTypeField] === Resources.historySameDocumentType;
    else if (event.method === Resources.frameRequestedNavigationEvent)
      tab.asked = url;
    else if (NavigationEvents.isMove(event, frameId))
      this.moveWithin(tab, url);
  }

  // A new view has no frame but its main one until it shows its first page.
  private isMainFrame(viewId: string, tab: WatchedTab, frameId: string): boolean {
    return Object.isNull(tab.frameId) ? tab.isNew || this.readFrame(viewId) === frameId : tab.frameId === frameId;
  }

  private begin(tab: WatchedTab, url: string, type: string): void {
    tab.start = new VisitStart(url, this.openHoldCountOf(tab), this.takeKept(tab, url) || Resources.repeatedNavigationTypes.includes(type), tab.asked === url,
      VisitWatch.take(this.chosen, tab, url) || tab.pressed === url, tab.isNew || this.isCounted(tab));
    tab.asked = null;
    tab.pressed = null;
  }

  // Whether the address is the one the restored tab shows again, which then is no more. Another one leaves it, since the first load may have gone unseen.
  private takeKept(tab: WatchedTab, url: string): boolean {
    return VisitWatch.take(this.kept, tab, url);
  }

  private commit(tab: WatchedTab, event: WebViewProtocolEvent): void {
    const { start }: WatchedTab = tab;
    tab.start = null;
    this.show(tab, VisitWatch.visitOf(event), start);
    // Whatever page came, no later one is the restored tab's first. A new view's own empty page comes before that one.
    if (NavigationEvents.committedAddressOf(event) !== Resources.blank) {
      this.kept.delete(tab.instance);
      if (!VisitWatch.isFailed(event))
        this.endOpening(tab);
    }
  }

  private endOpening(tab: WatchedTab): void {
    tab.endOpening();
    this.tellShown(tab.instance);
  }

  // The tab shows another document, whose visit is null when the history doesn't keep it, and whose start is null when it went unseen.
  private show(tab: WatchedTab, visit: Visit | null, start: VisitStart | null): void {
    const { entry }: WatchedTab = tab;
    const holdCount: number | null = Object.isNull(start) ? VisitWatch.unseenHoldCount(tab) : start.holdCount;
    const isCounted: boolean = !Object.isNull(holdCount) && this.openHoldCountOf(tab) === holdCount;
    const isRepeat: boolean = start?.isRepeat ?? (!Object.isNull(visit) && this.takeKept(tab, visit.url));
    tab.stopWaiting();
    tab.isNew = false;
    tab.isSteppingInDocument = false;
    tab.holdCount = isCounted ? holdCount : null;
    tab.shownUrl = visit?.url ?? null;
    tab.entry = isCounted ? visit : null;
    if (Object.isNull(tab.entry))
      return;
    const isByPage: boolean = VisitWatch.isByPage(tab, start);
    if (!isRepeat && isByPage && tab.isOpenedByPage)
      this.history.add(tab.entry, true);
    else if (!isRepeat)
      this.save(tab.entry, isByPage, entry);
    this.nameEntry(tab);
  }

  // The page moved within its document, as sites do that change their pages by script.
  private moveWithin(tab: WatchedTab, url: string): void {
    const { isSteppingInDocument, entry }: WatchedTab = tab;
    tab.isSteppingInDocument = false;
    tab.asked = null;
    const visit: Visit | null = Visit.read(url, Date.now());
    if (visit?.url === tab.shownUrl)
      return;
    tab.stopWaiting();
    tab.shownUrl = visit?.url ?? null;
    tab.entry = null;
    const holdCount: number | null = this.openHoldCountOf(tab);
    if (Object.isNull(visit) || !this.isCounted(tab))
      return;
    if (isSteppingInDocument) {
      tab.entry = visit;
      this.nameEntry(tab);
      return;
    }
    tab.waitFor(visit, Resources.moveSettleMilliseconds, move => {
      const settled: Visit | null = Visit.read(url, Date.now());
      if (Object.isNull(settled) || this.openHoldCountOf(tab) !== holdCount)
        return;
      tab.entry = settled;
      this.save(settled, true, entry, () => move.isDropped);
      this.nameEntry(tab);
    });
  }

  // An entry the page adds by itself beyond its share takes the place of the tab's last one, unless that is the person's own.
  private save(visit: Visit, isByPage: boolean, before: Visit | null, isDropped: () => boolean = () => false): void {
    if (!isByPage || this.quota.take(visit.host, visit.visitedAt))
      this.history.add(visit, isByPage, isDropped);
    else if (!Object.isNull(before))
      this.history.move(before, visit, isDropped);
  }

  private nameEntry(tab: WatchedTab): void {
    if (!Object.isNull(tab.entry) && tab.titledUrl === tab.entry.url && !String.isNullOrEmpty(tab.title))
      this.history.name(tab.entry, tab.title);
  }

  // Whether the shown document is the person's, or they went on in it themself after an agent did, and no agent has acted there since.
  private isCounted(tab: WatchedTab): boolean {
    const holdCount: number | null = this.openHoldCountOf(tab);
    return !Object.isNull(holdCount) && (tab.holdCount === holdCount || this.origins.isResumed(tab.instance));
  }

  private openHoldCountOf(tab: WatchedTab): number | null {
    return this.origins.isOpenPage(tab.instance) ? this.origins.holdCountOf(tab.instance) : null;
  }

  // Whether the tab's address in the map is this one, which then is no more.
  private static take(addresses: Map<string, string>, tab: WatchedTab, url: string): boolean {
    const address: string | undefined = addresses.get(tab.instance);
    return !Object.isUndefined(address) && Visit.read(address, Date.now())?.url === Visit.read(url, Date.now())?.url && addresses.delete(tab.instance);
  }

  // Whether a page chose the address that the tab shows. No page was there yet to choose the first one of a tab the person opened.
  private static isByPage(tab: WatchedTab, start: VisitStart | null): boolean {
    return (!tab.isOpenedByPerson || start?.isAsked === true) && (start?.isByPage ?? true);
  }

  // A page whose load began unseen counts only as a new view's first, in a tab no agent ever acted in and that opened from no such tab.
  private static unseenHoldCount(tab: WatchedTab): number | null {
    return tab.isNew ? 0 : null;
  }

  // Null for a page that failed to load, or one the history doesn't keep.
  private static visitOf(event: WebViewProtocolEvent): Visit | null {
    return VisitWatch.isFailed(event) ? null : Visit.read(NavigationEvents.committedAddressOf(event), Date.now());
  }

  private static isFailed(event: WebViewProtocolEvent): boolean {
    const frame: JsonValue | undefined = event.params[Resources.frameField];
    return JsonShapes.isObject(frame) && !Object.isUndefined(frame[Resources.unreachableUrlField]);
  }

  // A page without a title of its own has its address for one.
  private static isAddress(title: string, address: string): boolean {
    const url: URL | null = URL.parse(address);
    return !Object.isNull(url) && [url.href, `${url.host}${url.pathname}${url.search}${url.hash}`].some(t => t === title || t === `${title}/`);
  }
}
