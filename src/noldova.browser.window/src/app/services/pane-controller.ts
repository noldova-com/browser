/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewNavigationKind, type WebViewNavigation } from "@noldova/desktop.protocol";
import type { IWebViewFound, IWebViewHandle, WebViewDismissal } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import type { AddressRefusal } from "../enums/address-refusal.ts";
import { PaneState } from "../enums/pane-state.ts";
import { RefusalCause } from "../enums/refusal-cause.ts";
import type { RefusedRequest } from "../enums/refused-request.ts";
import { PaneUnavailableException } from "../exceptions/pane-unavailable.exception.ts";
import { PaneStatus } from "../models/pane-status.ts";
import { PopupOffer } from "../models/popup-offer.ts";
import type { ViewEvent } from "../models/view-event.ts";
import type { ViewKeyEvent } from "../models/view-key-event.ts";
import type { ViewNewWindowEvent } from "../models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../models/view-refusal-event.ts";
import { ViewStateEvent } from "../models/view-state-event.ts";
import { NavigationStarts } from "./navigation-starts.ts";
import { PagePermissions } from "./page-permissions.ts";
import { PaneHearing } from "./pane-hearing.ts";
import { WebViewEventReader } from "./web-view-event-reader.ts";

export class PaneController {
  private readonly view: IWebViewHandle | null;
  private readonly listeners: Set<(status: PaneStatus) => void> = new Set<(status: PaneStatus) => void>();
  private readonly hearing: PaneHearing;
  private readonly unsubscribe: () => void;
  private readonly keepsToList: () => boolean;
  private readonly resume: () => Promise<void> | null;
  private readonly keepsAsking: () => boolean;
  private current: PaneStatus;
  private isClosed: boolean = false;
  private usualZoom: number = 1;
  private isZoomed: boolean = false;
  // The origin on this computer or its network the person last opened here, whose page they may bring back after it crashed.
  private openedLocal: string | null = null;
  // The zooms this controller itself is setting: the view tells of them as it does of the person's keys and wheel, and before it answers.
  private readonly ownZooms: number[] = [];
  private readonly permissions: PagePermissions;
  // The address the tab had before the app closed, until its view shows a page. Asked for, it brings back the tab's earlier pages with it.
  private kept: string | null = null;
  // Whether Back and Forward may still lead to pages from before the app closed, which are no step of the person's out of an agent's list.
  private isBroughtBack: boolean = false;

  public constructor(view: IWebViewHandle | null, keepsToList: () => boolean = () => true, resume: () => Promise<void> | null = () => null,
    keepsAsking: () => boolean = () => false) {
    this.view = view;
    this.permissions = PagePermissions.of(this, view);
    this.keepsToList = keepsToList;
    this.resume = resume;
    this.keepsAsking = keepsAsking;
    this.current = view === null ? PaneStatus.unavailable : PaneStatus.empty;
    this.hearing = new PaneHearing(t => this.update(this.current.apply(t, this.keepsToList())));
    this.hearing.onZoom(t => {
      if (!this.ownZooms.includes(t))
        this.isZoomed = true;
    });
    this.unsubscribe = view === null ? () => undefined : view.subscribe(t => {
      this.permissions.hear(t);
      this.follow(WebViewEventReader.read(t));
    });
  }

  public get status(): PaneStatus {
    return this.current;
  }

  public get zoom(): number {
    return this.hearing.zoom;
  }

  // The zoom the page has until the person zooms it, and again once they reset it.
  public get defaultZoom(): number {
    return this.usualZoom;
  }

  // The zoom the person gave the page, or null while it has the usual one.
  public get ownZoom(): number | null {
    return this.isZoomed ? this.zoom : null;
  }

  public get favicon(): string | null {
    return this.hearing.favicon;
  }

  public get isPdfHidden(): boolean {
    return this.hearing.isPdfHidden;
  }

  public onChange(listener: (status: PaneStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public onNewWindow(listener: (event: ViewNewWindowEvent) => void): () => void {
    return this.hearing.onNewWindow(listener);
  }

  public onKey(listener: (event: ViewKeyEvent) => void): () => void {
    return this.hearing.onKey(listener);
  }

  public onZoom(listener: (factor: number) => void): () => void {
    return this.hearing.onZoom(listener);
  }

  public onFavicon(listener: (image: string | null) => void): () => void {
    return this.hearing.onFavicon(listener);
  }

  // While a page has the focus, its clicks and keys go to it alone, so a list open over the page asks here when to close.
  public watchDismissal(listener: (reason: WebViewDismissal) => void): () => void {
    return this.view === null ? () => undefined : this.view.watchDismissal(listener);
  }

  public onRefusedRedirect(listener: (event: ViewRefusalEvent) => boolean): () => void {
    return this.hearing.onRefusedRedirect(listener);
  }

  public onRefusedPress(listener: (event: ViewRefusalEvent) => boolean): () => void {
    return this.hearing.onRefusedPress(listener);
  }

  public followNavigation(): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.navigate());
  }

  public refuseNavigation(origin: string, address: string | null = null, cause: RefusalCause = RefusalCause.Address): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.refuse(origin, false, address, cause));
  }

  // The view may come back with the pages the tab had, the one at this address on show.
  public bringBack(url: string): void {
    this.kept = url;
    this.isBroughtBack = true;
  }

  // An address the person asked for counts as their press, so a file it leads to is saved without asking again. One that keeps asking makes no
  // earlier answer to what a page may use count, as in a tab an agent has controlled.
  // Noldova Desktop opens an address on this computer or its network for this load alone, when the person asked for it themself.
  public async navigateAsync(url: string, isAsked: boolean = false, opensLocal: boolean = false, keepsAsking: boolean = false): Promise<WebViewNavigation> {
    if (isAsked)
      this.isBroughtBack = false;
    if (opensLocal)
      this.openedLocal = new URL(url).origin;
    const answer: WebViewNavigation = await this.startNavigation().navigateAsync(url, { countsAsPress: isAsked, keepsAsking, ...opensLocal ? { opensLocal } : {},
      ...url === this.kept ? { isOpening: true } : {} });
    if (answer.kind === WebViewNavigationKind.Started)
      this.kept = null;
    return this.followAnswer(answer, url);
  }

  // The tab came back with an address on this computer or its network, so it waits for the person's Reload, or Enter in the address field.
  public waitForPerson(url: string, title: string = ""): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.wait(url, title));
  }

  // The history entry back or forward goes to isn't known here, so a refusal of one names its origin alone.
  public async goBackAsync(): Promise<WebViewNavigation> {
    const resuming: Promise<void> | null = this.resumeInHistory();
    if (resuming !== null)
      await resuming;
    return this.followHistory(await this.startNavigation().goBackAsync());
  }

  public async goForwardAsync(): Promise<WebViewNavigation> {
    const resuming: Promise<void> | null = this.resumeInHistory();
    if (resuming !== null)
      await resuming;
    return this.followHistory(await this.startNavigation().goForwardAsync());
  }

  // Noldova Desktop brings a crashed page back only by a navigation, and answers its reload with no history, as it does after a refused
  // navigation leaves the page crashed under the refusal; so a reload that finds no history loads the page's address again. The person asks for
  // an address on this computer or its network by it only where the tab waits for that, or where the page they opened there crashed.
  public async reloadAsync(): Promise<WebViewNavigation> {
    this.isBroughtBack = false;
    const resuming: Promise<void> | null = this.resume();
    if (resuming !== null)
      await resuming;
    const address: string = this.current.url;
    if (this.current.isWaiting)
      return this.navigateAsync(address, false, true, this.keepsAsking());
    const isOpened: boolean = this.current.state === PaneState.Crashed && this.openedLocal !== null && URL.parse(address)?.origin === this.openedLocal;
    const answer: WebViewNavigation = this.followAnswer(await this.startNavigation().reloadAsync(), address);
    return answer.kind === WebViewNavigationKind.NoHistory && address !== "" ? this.navigateAsync(address, false, isOpened, this.keepsAsking()) : answer;
  }

  public async stopAsync(): Promise<WebViewNavigation> {
    return this.followAnswer(await this.requireView().stopAsync(), null);
  }

  public async zoomInAsync(): Promise<number> {
    const view: IWebViewHandle = this.requireView();
    this.isZoomed = true;
    return this.hearing.zoomTo(await view.zoomInAsync());
  }

  public async zoomOutAsync(): Promise<number> {
    const view: IWebViewHandle = this.requireView();
    this.isZoomed = true;
    return this.hearing.zoomTo(await view.zoomOutAsync());
  }

  public async resetZoomAsync(): Promise<number> {
    const view: IWebViewHandle = this.requireView();
    this.isZoomed = false;
    return this.setOwnZoomAsync(view, this.usualZoom);
  }

  // A page the person zoomed keeps its zoom until they reset it. While an earlier zoom is still being set, the page's own isn't known yet.
  public async useZoomAsync(factor: number): Promise<void> {
    this.usualZoom = factor;
    if (!this.isZoomed && (this.ownZooms.length > 0 || factor !== this.hearing.zoom) && !this.isClosed && this.view !== null)
      await this.setOwnZoomAsync(this.view, factor);
  }

  // The page comes back at the zoom the person gave it before its tab slept.
  public async restoreZoomAsync(factor: number): Promise<void> {
    const view: IWebViewHandle = this.requireView();
    this.isZoomed = true;
    await this.setOwnZoomAsync(view, factor);
  }

  public async findAsync(text: string): Promise<IWebViewFound> {
    return this.requireView().findAsync(text);
  }

  public async findNextAsync(): Promise<IWebViewFound> {
    return this.requireView().findNextAsync();
  }

  public async findPreviousAsync(): Promise<IWebViewFound> {
    return this.requireView().findPreviousAsync();
  }

  public endFind(): void {
    if (this.view !== null && !this.isClosed)
      this.view.endFind();
  }

  public dismissRequest(): void {
    this.update(this.current.dismissRequest());
  }

  public refuseAddress(reason: AddressRefusal, origin: string | null = null): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.refuseAddress(reason, origin));
  }

  public offerPopup(address: string, origin: string | null): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.offerPopup(new PopupOffer(address, origin)));
  }

  public refuseRequest(request: RefusedRequest, target: string | null = null): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.refuseRequest(request, target));
  }

  public dismissAddress(): void {
    this.update(this.current.dismissAddress());
  }

  public dismissPopup(): void {
    this.update(this.current.dismissPopup());
  }

  public close(): void {
    if (this.isClosed)
      return;
    this.isClosed = true;
    this.unsubscribe();
    this.listeners.clear();
    NavigationStarts.forget(this);
    this.hearing.clear();
    this.view?.close();
  }

  private async setOwnZoomAsync(view: IWebViewHandle, factor: number): Promise<number> {
    this.ownZooms.push(factor);
    try {
      return this.hearing.zoomTo(await view.setZoomAsync(factor));
    }
    finally {
      this.ownZooms.splice(this.ownZooms.indexOf(factor), 1);
    }
  }

  // Back and Forward are the person's own step in a tab an agent acted in, but not among the pages the tab came back with after a restart.
  private resumeInHistory(): Promise<void> | null {
    return this.isBroughtBack ? null : this.resume();
  }

  // A page from before the restart opened once, so a tab still held to its workspace's sites refuses it for the list, and the person may type its address.
  private followHistory(answer: WebViewNavigation): WebViewNavigation {
    if (!this.isBroughtBack || !this.keepsToList() || answer.kind !== WebViewNavigationKind.Refused || answer.origin === null)
      return this.followAnswer(answer, null);
    this.refuseNavigation(answer.origin, null, RefusalCause.Sites);
    return answer;
  }

  // A redirect chose its address, not the person, so a page left there by a refused one isn't brought back as theirs.
  private follow(event: ViewEvent | null): void {
    if (event instanceof ViewRefusalEvent && event.isRedirect)
      this.openedLocal = null;
    if (event instanceof ViewStateEvent && event.address !== Resources.blankPage)
      this.kept = null;
    if (event !== null)
      event.followIn(this.hearing);
  }

  // The answer doesn't say why, so one in a tab that keeps to its workspace's sites gives no cause, while an open tab has only one left.
  private followAnswer(answer: WebViewNavigation, address: string | null): WebViewNavigation {
    if (answer.kind === WebViewNavigationKind.Refused && answer.origin !== null && !this.isClosed)
      this.update(this.current.refuse(answer.origin, false, address, this.keepsToList() ? RefusalCause.Address : Resources.refusalCauseOf(address ?? answer.origin, false)));
    return answer;
  }

  private startNavigation(): IWebViewHandle {
    const view: IWebViewHandle = this.requireView();
    this.followNavigation();
    NavigationStarts.tell(this);
    return view;
  }

  private requireView(): IWebViewHandle {
    if (this.view === null || this.isClosed || this.current === PaneStatus.unavailable)
      throw new PaneUnavailableException();
    return this.view;
  }

  private update(status: PaneStatus): void {
    if (status === this.current)
      return;
    this.current = status;
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners])
      listener(this.current);
  }
}
