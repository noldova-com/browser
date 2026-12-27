/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type WebViewEvent, WebViewEventKind, WebViewNavigationKind, type WebViewNavigation, WebViewZooms } from "@noldova/desktop.protocol";
import type { IWebViewFound, IWebViewHandle, WebViewDismissal } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import type { AddressRefusal } from "../enums/address-refusal.ts";
import { FormQuestion } from "../enums/form-question.ts";
import { PaneState } from "../enums/pane-state.ts";
import { RefusalCause } from "../enums/refusal-cause.ts";
import type { RefusedRequest } from "../enums/refused-request.ts";
import { PaneUnavailableException } from "../exceptions/pane-unavailable.exception.ts";
import { EnteredAddress } from "../models/entered-address.ts";
import { PageLead } from "../models/page-lead.ts";
import { PaneStatus } from "../models/pane-status.ts";
import { PopupOffer } from "../models/popup-offer.ts";
import type { ViewEvent } from "../models/view-event.ts";
import type { ViewHistoryEvent } from "../models/view-history-event.ts";
import type { ViewKeyEvent } from "../models/view-key-event.ts";
import type { ViewNewWindowEvent } from "../models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../models/view-refusal-event.ts";
import { ViewStateEvent } from "../models/view-state-event.ts";
import { NavigationStarts } from "./navigation-starts.ts";
import { PagePermissions } from "./page-permissions.ts";
import { PageSecurityKeys } from "./page-security-keys.ts";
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
  // Whether an address is on this computer or its network and so opens only for the person or for a page that leads there.
  private readonly isLocal: (address: string) => boolean;
  private current: PaneStatus;
  private isClosed: boolean = false;
  private zooms: WebViewZooms = new WebViewZooms(1);
  private isZoomed: boolean = false;
  // The origin on this computer or its network the person opened here, whose page they may bring back after it crashed, until the tab goes on to
  // another origin, since a page may have led it back from there.
  private openedLocal: string | null = null;
  // What led the tab to its address when a page chose it, which holds when that address is brought back after a crash, until the tab goes on.
  private lead: PageLead | null = null;
  private ledTo: string | null = null;
  // Whether a page led the tab to the address it waits at for the person.
  private waitsLed: boolean = false;
  // The navigations Noldova Desktop has not answered yet.
  private unanswered: number = 0;
  // The zooms this controller itself is setting: the view tells of them as it does of the person's keys and wheel, and before it answers.
  private readonly ownZooms: number[] = [];
  private readonly siteZoomListeners: Set<(host: string, zoom: number | null) => void> = new Set<(host: string, zoom: number | null) => void>();
  private readonly permissions: PagePermissions;
  private readonly securityKeys: PageSecurityKeys;
  // The address the tab had before the app closed, until its view shows a page. The first navigation goes to it and brings back the tab's earlier pages with it.
  private kept: string | null = null;
  // Whether Back and Forward may still lead to pages from before the app closed, which are no step of the person's out of an agent's list.
  private isBroughtBack: boolean = false;
  private readonly entered: WritableSignal<EnteredAddress | null> = signal(null);
  private formQuestion: FormQuestion = FormQuestion.None;
  // Whether the end of a load that led to another address, where Pages goes on, is still to come. It may come only after the next load began to start.
  private isPassedEndDue: boolean = false;
  // Whether that end came and the next load didn't begin yet.
  private readonly goingOn: WritableSignal<boolean> = signal(false);
  // The address of the page the pane showed as its navigation started, also one still loading, which stays through the addresses that one leads to.
  private leftUrl: string = "";

  public constructor(view: IWebViewHandle | null, keepsToList: () => boolean = () => true, resume: () => Promise<void> | null = () => null,
    keepsAsking: () => boolean = () => false, isLocal: (address: string) => boolean = () => false) {
    this.view = view;
    this.permissions = PagePermissions.of(this, view);
    this.securityKeys = PageSecurityKeys.of(this, view);
    this.keepsToList = keepsToList;
    this.resume = resume;
    this.keepsAsking = keepsAsking;
    this.isLocal = isLocal;
    this.current = view === null ? PaneStatus.unavailable : PaneStatus.empty;
    this.hearing = new PaneHearing(t => this.update(this.current.apply(t, this.keepsToList())));
    this.hearing.onZoom((factor, isBySite) => {
      if (isBySite)
        this.isZoomed = false;
      if (isBySite || this.ownZooms.includes(factor))
        return;
      this.isZoomed = true;
      this.tellSiteZoom(factor);
    });
    this.unsubscribe = view === null ? () => undefined : view.subscribe(t => {
      this.permissions.hear(t);
      this.securityKeys.hear(t);
      this.follow(WebViewEventReader.read(t));
      this.hearBox(t);
    });
  }

  public get status(): PaneStatus {
    return this.current;
  }

  // Whether the tab shows, or waits at, an address on this computer or its network that a page led it to, not the person.
  public get isLed(): boolean {
    return this.current.isWaiting ? this.waitsLed : this.isLocal(this.current.url) && PaneController.originOf(this.current.url) !== this.openedLocal;
  }

  public get zoom(): number {
    return this.hearing.zoom;
  }

  // The zoom the page has until the person zooms it, and again once they reset it.
  public get defaultZoom(): number {
    return this.zooms.usual;
  }

  // Whether a reset changes anything, now or once Settings has another zoom: the page's site may have a zoom of its own that equals the default one.
  public get canResetZoom(): boolean {
    return this.zoom !== this.zooms.usual || this.zooms.hosts?.has(this.host) === true;
  }

  // The zoom the person gave the page, or null while it has the usual one or its site's remembered one.
  public get ownZoom(): number | null {
    return this.isZoomed && this.zooms.hosts === null ? this.zoom : null;
  }

  public get favicon(): string | null {
    return this.hearing.favicon;
  }

  // The address the person entered, from the start of its navigation until its page arrives or its load ends. It reads a signal.
  public get loadingAddress(): string | null {
    return this.entered()?.url ?? null;
  }

  // Whether the pane goes on to where its load led, between the end of that load and the start of the next one. For the person it still loads. It reads a signal.
  public get isGoingOn(): boolean {
    return this.goingOn();
  }

  public get isPdfHidden(): boolean {
    return this.hearing.isPdfHidden;
  }

  // Whether the view shows in the place of a failed load, so Noldova Desktop's question whether to send the page's form again can show over it.
  public get asksForm(): boolean {
    return this.formQuestion !== FormQuestion.None;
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

  public onHistory(listener: (event: ViewHistoryEvent) => void): () => void {
    return this.hearing.onHistory(listener);
  }

  public onZoom(listener: (factor: number) => void): () => void {
    return this.hearing.onZoom(listener);
  }

  // The person zoomed the site the page is of, or with no zoom reset it. Only a page whose site's zoom is remembered tells it.
  public onSiteZoom(listener: (host: string, zoom: number | null) => void): () => void {
    this.siteZoomListeners.add(listener);
    return () => this.siteZoomListeners.delete(listener);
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
  // The address the person entered shows while the one it leads to loads. One that a page led to doesn't, since that page is still the one shown.
  public async navigateAsync(url: string, isAsked: boolean = false, opensLocal: boolean = false, keepsAsking: boolean = false,
    enteredAddress: string | null = null, lead: PageLead | null = null): Promise<WebViewNavigation> {
    if (isAsked)
      this.isBroughtBack = false;
    this.noteOpened(url, opensLocal, lead);
    const isPassing: boolean = this.entered()?.isPassing === true;
    const view: IWebViewHandle = this.startNavigation();
    const entered: EnteredAddress | null = enteredAddress === null ? null : new EnteredAddress(enteredAddress, this.current, isPassing);
    this.entered.set(entered);
    let isStarted: boolean = false;
    this.unanswered += 1;
    try {
      const isOpening: boolean = url === this.kept;
      if (!isOpening)
        this.openKept(view);
      const given: WebViewNavigation = await view.navigateAsync(url, { countsAsPress: isAsked, keepsAsking: keepsAsking || isOpening && this.keepsAsking(),
        ...opensLocal ? { opensLocal } : {}, ...isOpening ? { isOpening } : {},
        ...lead === null ? {} : { pageOrigin: lead.origin }, ...lead === null || lead.form === null ? {} : { form: lead.form } });
      if (given.kind === WebViewNavigationKind.Started)
        this.kept = null;
      const answer: WebViewNavigation = this.followAnswer(given, url);
      isStarted = answer.kind === WebViewNavigationKind.Started;
      return answer;
    }
    finally {
      this.unanswered -= 1;
      if (entered !== null && this.entered() === entered && (!isStarted || entered.isOver(this.current, true)))
        this.entered.set(null);
    }
  }

  // Before the first address the person goes to instead of the kept one, so that the tab's earlier pages are behind it. Noldova Desktop still
  // refuses a kept address on this computer or its network, which nobody asked for here, and keeps its pages for the address that follows.
  private openKept(view: IWebViewHandle): void {
    if (this.kept === null)
      return;
    view.navigateAsync(this.kept, { countsAsPress: false, keepsAsking: this.keepsAsking(), isOpening: true })
      .then(({ kind }) => {
        if (kind === WebViewNavigationKind.Started)
          this.kept = null;
      })
      .catch(() => undefined);
  }

  // Loads the page of another tab's history that the view opened with a copy of, or the address when there is none to load.
  public async openCopyAsync(url: string, opensLocal: boolean, keepsAsking: boolean, lead: PageLead | null = null): Promise<WebViewNavigation> {
    this.noteOpened(url, opensLocal, lead);
    const given: WebViewNavigation = await this.startNavigation().navigateAsync(url, { isOpening: true, keepsAsking, ...opensLocal ? { opensLocal } : {},
      ...lead === null ? {} : { pageOrigin: lead.origin } });
    if (given.kind === WebViewNavigationKind.Started)
      this.kept = null;
    return this.followAnswer(given, url);
  }

  // The tab came back with an address on this computer or its network, so it waits for the person's Reload, or Enter in the address field. Reload
  // opens one a page led to as a page's choice again.
  public waitForPerson(url: string, title: string = "", isLed: boolean = false): void {
    this.waitsLed = isLed;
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
  // an address on this computer or its network by it only where the tab waits for that, or where the page they opened there crashed. Any other
  // page there that crashed comes back as a page's choice.
  public async reloadAsync(): Promise<WebViewNavigation> {
    this.isBroughtBack = false;
    const resuming: Promise<void> | null = this.resume();
    if (resuming !== null)
      await resuming;
    const address: string = this.current.url;
    if (this.current.isWaiting)
      return this.navigateAsync(address, false, !this.waitsLed, this.keepsAsking(), null, this.waitsLed ? new PageLead(null) : null);
    const isCrashed: boolean = this.current.state === PaneState.Crashed;
    const isPersons: boolean = isCrashed && this.openedLocal !== null && PaneController.originOf(address) === this.openedLocal;
    const lead: PageLead | null = !isCrashed || isPersons ? null : address === this.ledTo ? this.lead : this.isLocal(address) ? new PageLead(null) : null;
    const answer: WebViewNavigation = this.followAnswer(await this.startNavigation().reloadAsync(), address);
    return answer.kind === WebViewNavigationKind.NoHistory && address !== "" ? this.navigateAsync(address, false, isPersons, this.keepsAsking(), null, lead) : answer;
  }

  // Asks once the view shows, and once for each question that couldn't.
  public async askFormAsync(): Promise<void> {
    if (this.formQuestion !== FormQuestion.Due)
      return;
    this.formQuestion = FormQuestion.Asked;
    let isStarted: boolean = false;
    try {
      isStarted = this.followAnswer(await this.requireView().reloadAsync(), this.current.url).kind === WebViewNavigationKind.Started;
    }
    finally {
      if (!isStarted)
        this.endFormQuestion();
    }
  }

  public endFormQuestion(): void {
    if (this.formQuestion === FormQuestion.Asked)
      this.turnFormQuestion(FormQuestion.None);
  }

  public async stopAsync(): Promise<WebViewNavigation> {
    const view: IWebViewHandle = this.requireView();
    this.entered.set(null);
    this.leaveRedirect();
    return this.followAnswer(await view.stopAsync(), null);
  }

  // The redirect of the entered address leads nowhere after all, so the pane says its page's own address again, and is empty without a page.
  public leaveRedirect(): void {
    if (this.entered()?.isPassing === true)
      this.entered.set(null);
    this.isPassedEndDue = false;
    const isLeft: boolean = this.goingOn();
    this.goingOn.set(false);
    const settled: PaneStatus = this.current.settle();
    if (!this.isClosed && settled !== this.current)
      this.update(settled);
    else if (isLeft)
      this.notify();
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
    const zoom: Promise<number> = this.setOwnZoomAsync(view, this.zooms.usual);
    this.tellSiteZoom(this.zooms.usual);
    return zoom;
  }

  public useZoomAsync(factor: number): Promise<void> {
    return this.useZoomsAsync(new WebViewZooms(factor, this.zooms.hosts));
  }

  // Without the zooms of sites, a page the person zoomed keeps its zoom until they reset it, as one that no site is on always does. With them, it has its site's, and Noldova Desktop
  // gives the page of another site its own as it comes.
  public async useZoomsAsync(zooms: WebViewZooms): Promise<void> {
    const before: WebViewZooms = this.zooms;
    this.zooms = zooms;
    if (zooms.hosts === null && before.hosts !== null)
      this.isZoomed = this.hearing.zoom !== before.usual;
    if (this.isClosed || this.view === null)
      return;
    const given: Promise<void> = zooms.hosts === null && before.hosts === null ? Promise.resolve() : this.view.setZoomsAsync(zooms);
    await Promise.all([given, this.takeZoomAsync(this.view)]);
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

  public offerPopup(address: string, origin: string | null, form: string | null = null): void {
    if (!this.isClosed && this.current !== PaneStatus.unavailable)
      this.update(this.current.offerPopup(new PopupOffer(address, origin, form)));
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
    this.siteZoomListeners.clear();
    NavigationStarts.forget(this);
    this.hearing.clear();
    this.view?.close();
  }

  // Noldova Desktop asks the person before it sends a form again, but not over a hidden view, as a failed load's is, and says so. One that
  // couldn't show over the shown view either, as in a tab behind another, ends there.
  private hearBox(event: WebViewEvent): void {
    if (event.kind !== WebViewEventKind.RequestRefused || event.details[Resources.requestField] !== Resources.boxRequest)
      return;
    if (this.formQuestion === FormQuestion.Asked)
      this.endFormQuestion();
    else if (this.current.state === PaneState.Failed)
      this.turnFormQuestion(FormQuestion.Due);
  }

  private turnFormQuestion(question: FormQuestion): void {
    if (question === this.formQuestion)
      return;
    this.formQuestion = question;
    this.notify();
  }

  // The host of the page's address, or nothing for a page that isn't a site's.
  private get host(): string {
    const address: URL | null = URL.parse(this.current.url);
    return address !== null && Resources.siteProtocols.includes(address.protocol) ? address.hostname : "";
  }

  private tellSiteZoom(factor: number): void {
    const host: string = this.host;
    if (this.zooms.hosts === null || host === "")
      return;
    for (const listener of [...this.siteZoomListeners])
      listener(host, factor === this.zooms.usual ? null : factor);
  }

  // While an earlier zoom is still being set, the page's own isn't known yet. A page of another site may come meanwhile.
  private async takeZoomAsync(view: IWebViewHandle): Promise<void> {
    const host: string = this.host;
    if (this.isZoomed && (this.zooms.hosts === null || host === ""))
      return;
    const factor: number = this.zooms.zoomOf(host);
    if (factor !== (this.ownZooms.at(-1) ?? this.hearing.zoom))
      await this.setOwnZoomAsync(view, factor);
    if (host !== this.host && !this.isClosed)
      await this.takeZoomAsync(view);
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
    if (event instanceof ViewStateEvent)
      this.noteLeft(event.address, event.isLoading);
    if (event !== null)
      event.followIn(this.hearing);
    // Pages goes on to where a refused redirect of an entered address leads, unless the refusal shows.
    if (event instanceof ViewRefusalEvent && event.isRedirect && this.current.state !== PaneState.Refused) {
      this.entered()?.pass();
      this.isPassedEndDue = this.current.state === PaneState.Loading;
    }
  }

  private noteOpened(url: string, opensLocal: boolean, lead: PageLead | null): void {
    if (!opensLocal && lead === null)
      return;
    this.openedLocal = opensLocal ? PaneController.originOf(url) : null;
    this.lead = lead;
    this.ledTo = lead === null ? null : new URL(url).href;
  }

  // The tab also went on when the load of what the person opened ended without its page, as a stopped one does.
  private noteLeft(next: string, isLoading: boolean): void {
    const shown: string = this.current.url;
    if (shown === this.ledTo && next !== shown) {
      this.lead = null;
      this.ledTo = null;
    }
    const isOver: boolean = PaneController.originOf(shown) === this.openedLocal || !isLoading && this.unanswered === 0;
    if (isOver && PaneController.originOf(next) !== this.openedLocal)
      this.openedLocal = null;
  }

  private static originOf(address: string): string | null {
    return URL.parse(address)?.origin ?? null;
  }

  // An answer says only when the site's name was the reason, so any other in a tab that keeps to its workspace's sites gives no cause, while an
  // open tab has only that one left.
  private followAnswer(answer: WebViewNavigation, address: string | null): WebViewNavigation {
    if (answer.kind === WebViewNavigationKind.Refused && answer.origin !== null && !this.isClosed) {
      const saysNoCause: boolean = this.keepsToList() && !answer.isUnreachable;
      this.update(this.current.refuse(answer.origin, false, address, saysNoCause ? RefusalCause.Address : Resources.refusalCauseOf(address ?? answer.origin, false)));
    }
    return answer;
  }

  private startNavigation(): IWebViewHandle {
    const view: IWebViewHandle = this.requireView();
    this.entered.set(null);
    if (!this.isPassedEndDue)
      this.leftUrl = this.current.url;
    this.followNavigation();
    NavigationStarts.tell(this);
    return view;
  }

  private requireView(): IWebViewHandle {
    if (this.view === null || this.isClosed || this.current === PaneStatus.unavailable)
      throw new PaneUnavailableException();
    return this.view;
  }

  private update(next: PaneStatus): void {
    if (next === this.current)
      return;
    const isEnd: boolean = this.isPassedEndDue && next.state !== PaneState.Loading;
    const status: PaneStatus = isEnd ? next.passOn() : next;
    this.isPassedEndDue &&= !isEnd;
    this.goingOn.set((isEnd || this.goingOn()) && status.state === PaneState.Loaded && status.url === this.leftUrl);
    this.current = status;
    if (this.entered()?.isOver(status, false) === true)
      this.entered.set(null);
    if (status.state !== PaneState.Failed)
      this.formQuestion = FormQuestion.None;
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners])
      listener(this.current);
  }
}
