/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type WebViewEvent, WebViewEventKind, WebViewNavigationKind, WebViewNavigation, WebViewZooms } from "@noldova/desktop.protocol";
import type { IWebViewFound, IWebViewHandle, WebViewDismissal } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import type { AddressRefusal } from "../enums/address-refusal.ts";
import { FormQuestion } from "../enums/form-question.ts";
import { PaneState } from "../enums/pane-state.ts";
import { RefusalCause } from "../enums/refusal-cause.ts";
import type { RefusedRequest } from "../enums/refused-request.ts";
import { PaneUnavailableException } from "../exceptions/pane-unavailable.exception.ts";
import { ChosenAddress } from "../models/chosen-address.ts";
import { EnteredAddress } from "../models/entered-address.ts";
import { PageLead } from "../models/page-lead.ts";
import { PaneStatus } from "../models/pane-status.ts";
import { PopupOffer } from "../models/popup-offer.ts";
import type { ViewEvent } from "../models/view-event.ts";
import type { ViewHistoryEvent } from "../models/view-history-event.ts";
import type { ViewKeyEvent } from "../models/view-key-event.ts";
import { ViewLoadFailureEvent } from "../models/view-load-failure-event.ts";
import type { ViewNewWindowEvent } from "../models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../models/view-refusal-event.ts";
import { ViewStateEvent } from "../models/view-state-event.ts";
import { AddressChoices } from "./address-choices.ts";
import { NavigationStarts } from "./navigation-starts.ts";
import { PagePermissions } from "./page-permissions.ts";
import { PageSecurityKeys } from "./page-security-keys.ts";
import { PaneHearing } from "./pane-hearing.ts";
import { WaitingReloads } from "./waiting-reloads.ts";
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
  // Counts the zooms the controller was given, so what reads whether a reset changes anything follows them.
  private readonly zoomsGiven: WritableSignal<number> = signal(0);
  private isZoomed: boolean = false;
  private readonly choices: AddressChoices;
  // Whether a page led the tab to the address it waits at for the person.
  private waitsLed: boolean = false;
  // The zooms this controller itself is setting: the view tells of them as it does of the person's keys and wheel, and before it answers.
  private readonly ownZooms: number[] = [];
  private readonly siteZoomListeners: Set<(host: string, zoom: number | null) => void> = new Set<(host: string, zoom: number | null) => void>();
  private readonly personZoomListeners: Set<(factor: number) => void> = new Set<(factor: number) => void>();
  private readonly linkPressListeners: Set<() => void> = new Set<() => void>();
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
  // How many addresses the person asked for Noldova Desktop hasn't answered yet.
  private unanswered: number = 0;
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
    this.choices = new AddressChoices(isLocal);
    this.current = view === null ? PaneStatus.unavailable : PaneStatus.empty;
    this.hearing = new PaneHearing(t => this.update(this.current.apply(t, this.keepsToList())));
    this.hearing.onZoom((factor, isBySite) => {
      if (isBySite)
        this.isZoomed = false;
      if (isBySite || this.ownZooms.includes(factor))
        return;
      this.isZoomed = true;
      this.tellSiteZoom(factor);
      this.tellPersonZoom(factor);
    });
    this.hearing.onZoomLimit(t => {
      if (!this.ownZooms.includes(t))
        this.tellPersonZoom(t);
    });
    this.unsubscribe = view === null ? () => undefined : view.subscribe(t => {
      this.permissions.hear(t);
      this.securityKeys.hear(t);
      if (t.kind === WebViewEventKind.LinkPressed)
        this.tellLinkPress();
      this.follow(WebViewEventReader.read(t));
      this.hearBox(t);
    });
  }

  public get status(): PaneStatus {
    return this.current;
  }

  // Whether the tab shows, or waits at, an address on this computer or its network that a page led it to, not the person.
  public get isLed(): boolean {
    return this.current.isWaiting ? this.waitsLed : this.isLocal(this.current.url) && this.choices.isLed;
  }

  public get zoom(): number {
    return this.hearing.zoom;
  }

  // The zoom the page has until the person zooms it, and again once they reset it.
  public get defaultZoom(): number {
    return this.zooms.usual;
  }

  // Whether a reset changes anything, now or once Settings has another zoom: the page's site may have a zoom of its own that equals the default one.
  // It reads a signal, which follows the zooms the controller is given, not the page's own.
  public get canResetZoom(): boolean {
    this.zoomsGiven();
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

  // Each step the person zooms the page by, with the keys, the wheel or the browser's own controls, also one that changes nothing at the smallest or greatest zoom.
  public onPersonZoom(listener: (factor: number) => void): () => void {
    this.personZoomListeners.add(listener);
    return () => this.personZoomListeners.delete(listener);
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

  // The person pressed a link of the page's main frame that loads another document there. Noldova Desktop tells it before the load, and never for
  // a script or an agent, a link in a child frame or one that stays on the page.
  public onLinkPress(listener: () => void): () => void {
    this.linkPressListeners.add(listener);
    return () => this.linkPressListeners.delete(listener);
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
    const isPassing: boolean = this.entered()?.isPassing === true;
    NavigationStarts.take(this);
    // The answer comes late when a name has to be looked up, and by then the person may have asked for something else.
    const isWanted: () => boolean = NavigationStarts.watchRequests(this);
    const view: IWebViewHandle = this.startNavigation();
    const entered: EnteredAddress | null = enteredAddress === null ? null : new EnteredAddress(enteredAddress, this.current, isPassing);
    this.entered.set(entered);
    const chosen: ChosenAddress | null = ChosenAddress.of(url, opensLocal, lead);
    this.choices.open(chosen);
    let isStarted: boolean = false;
    const asked: number = isAsked ? 1 : 0;
    this.unanswered += asked;
    try {
      const isOpening: boolean = url === this.kept;
      if (!isOpening)
        this.openKept(view);
      const given: WebViewNavigation = await view.navigateAsync(url, { countsAsPress: isAsked, keepsAsking: keepsAsking || isOpening && this.keepsAsking(),
        ...opensLocal ? { opensLocal } : {}, ...isOpening ? { isOpening } : {},
        ...lead === null ? {} : { pageOrigin: lead.origin }, ...lead === null || lead.form === null ? {} : { form: lead.form } });
      if (given.kind === WebViewNavigationKind.Started && isWanted())
        this.kept = null;
      const answer: WebViewNavigation = isWanted() ? this.followOpening(given, url, opensLocal && keepsAsking) : given;
      isStarted = answer.kind === WebViewNavigationKind.Started;
      return answer;
    }
    finally {
      this.unanswered -= asked;
      this.choices.answer(chosen, isStarted);
      if (entered !== null && this.entered() === entered && (!isStarted || entered.isOver(this.current, true)))
        this.entered.set(null);
    }
  }

  // The person entered something else, so an address of theirs that waits for its answer loads no more, also when the newer one goes nowhere.
  // Noldova Desktop's Stop ends it, and with it a page that still loads. Whether there was such an address.
  public dropUnanswered(): boolean {
    if (this.unanswered === 0)
      return false;
    this.stopAsync().catch(() => undefined);
    return true;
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
    const isWanted: () => boolean = NavigationStarts.watchRequests(this);
    const view: IWebViewHandle = this.startNavigation();
    this.choices.open(ChosenAddress.of(url, opensLocal, lead));
    const given: WebViewNavigation = await view.navigateAsync(url, { isOpening: true, keepsAsking, ...opensLocal ? { opensLocal } : {},
      ...lead === null ? {} : { pageOrigin: lead.origin } });
    if (given.kind === WebViewNavigationKind.Started)
      this.kept = null;
    return isWanted() ? this.followOpening(given, url, true) : given;
  }

  private followOpening(answer: WebViewNavigation, url: string, canBeFile: boolean): WebViewNavigation {
    if (canBeFile && answer.kind === WebViewNavigationKind.Refused && URL.parse(url)?.protocol === Resources.fileProtocol && !this.isClosed) {
      this.update(this.current.fail(new ViewLoadFailureEvent(url, Resources.fileFailureCode, Resources.closedFile)));
      return answer;
    }
    return this.followAnswer(answer, url);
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
    const isLatest: () => boolean = NavigationStarts.take(this);
    const resuming: Promise<void> | null = this.resumeInHistory();
    if (resuming !== null && !await this.keepsTurnAsync(resuming, isLatest))
      return new WebViewNavigation(WebViewNavigationKind.NoHistory);
    return this.stepAsync(t => t.goBackAsync());
  }

  public async goForwardAsync(): Promise<WebViewNavigation> {
    const isLatest: () => boolean = NavigationStarts.take(this);
    const resuming: Promise<void> | null = this.resumeInHistory();
    if (resuming !== null && !await this.keepsTurnAsync(resuming, isLatest))
      return new WebViewNavigation(WebViewNavigationKind.NoHistory);
    return this.stepAsync(t => t.goForwardAsync());
  }

  // Noldova Desktop brings a crashed page back only by a navigation, and answers its reload with no history, as it does after a refused
  // navigation leaves the page crashed under the refusal; so a reload that finds no history loads the page's address again. The person asks for
  // an address on this computer or its network by it only where the tab waits for that, or where the page they opened there crashed. Any other
  // page there that crashed comes back as a page's choice.
  public async reloadAsync(): Promise<WebViewNavigation> {
    this.isBroughtBack = false;
    const isLatest: () => boolean = NavigationStarts.take(this);
    const isWanted: () => boolean = NavigationStarts.watchRequests(this);
    const opening: Promise<boolean> | null = this.current.isWaiting ? WaitingReloads.start(this) : null;
    // Something newer that the person asked for meanwhile took this Reload's place, so it starts nothing.
    if (opening !== null && (!await opening || !this.current.isWaiting)) {
      this.requireView();
      return new WebViewNavigation(WebViewNavigationKind.NoHistory);
    }
    const resuming: Promise<void> | null = opening === null ? this.resume() : null;
    if (resuming !== null && !await this.keepsTurnAsync(resuming, isLatest))
      return new WebViewNavigation(WebViewNavigationKind.NoHistory);
    const address: string = this.current.url;
    if (this.current.isWaiting)
      return NavigationStarts.goOn(this, () => this.navigateAsync(address, false, !this.waitsLed, this.keepsAsking(), null, this.waitsLed ? new PageLead(null) : null));
    const isCrashed: boolean = this.current.state === PaneState.Crashed;
    const isPersons: boolean = isCrashed && !this.choices.isLed;
    const lead: PageLead | null = !isCrashed || isPersons ? null : this.choices.lead ?? (this.isLocal(address) ? new PageLead(null) : null);
    const given: WebViewNavigation = await this.startNavigation().reloadAsync();
    const answer: WebViewNavigation = isWanted() ? this.followAnswer(given, address) : given;
    return answer.kind === WebViewNavigationKind.NoHistory && address !== "" && isLatest()
      ? NavigationStarts.goOn(this, () => this.navigateAsync(address, false, isPersons, this.keepsAsking(), null, lead)) : answer;
  }

  // Asks once the view shows, and once for each question that couldn't.
  public async askFormAsync(): Promise<void> {
    if (this.formQuestion !== FormQuestion.Due)
      return;
    this.formQuestion = FormQuestion.Asked;
    const isWanted: () => boolean = NavigationStarts.watchRequests(this);
    let isStarted: boolean = false;
    try {
      const { url }: PaneStatus = this.current;
      const given: WebViewNavigation = await this.requireView().reloadAsync();
      isStarted = (isWanted() ? this.followAnswer(given, url) : given).kind === WebViewNavigationKind.Started;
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
    NavigationStarts.take(this);
    this.entered.set(null);
    this.choices.open(null);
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
    const reset: Promise<number> = this.setOwnZoomAsync(view, this.zooms.usual);
    this.tellSiteZoom(this.zooms.usual);
    const zoom: number = await reset;
    this.tellPersonZoom(zoom);
    return zoom;
  }

  public async toggleDeveloperToolsAsync(): Promise<void> {
    const view: IWebViewHandle = this.requireView();
    if (view.hasDeveloperTools)
      await view.closeDeveloperToolsAsync();
    else
      await view.openDeveloperToolsAsync();
  }

  public useZoomAsync(factor: number): Promise<void> {
    return this.useZoomsAsync(new WebViewZooms(factor, this.zooms.hosts));
  }

  // Without the zooms of sites, a page the person zoomed keeps its zoom until they reset it, as one that no site is on always does. With them, it has its site's, and Noldova Desktop
  // gives the page of another site its own as it comes.
  public async useZoomsAsync(zooms: WebViewZooms): Promise<void> {
    const before: WebViewZooms = this.zooms;
    this.zooms = zooms;
    this.zoomsGiven.update(t => t + 1);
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
    this.personZoomListeners.clear();
    this.linkPressListeners.clear();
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

  private tellPersonZoom(factor: number): void {
    for (const listener of [...this.personZoomListeners])
      listener(factor);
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

  private async stepAsync(go: (view: IWebViewHandle) => Promise<WebViewNavigation>): Promise<WebViewNavigation> {
    // Whether the person asked for nothing newer while the history's page waits for its answer.
    const isWanted: () => boolean = NavigationStarts.watchRequests(this);
    const view: IWebViewHandle = this.startNavigation();
    this.choices.step();
    const answer: WebViewNavigation = await go(view);
    this.choices.answerStep(answer.kind === WebViewNavigationKind.Started);
    return isWanted() ? this.followHistory(answer) : answer;
  }

  // The person asked for this navigation now, though it starts only after the wait, so it takes the place of what was asked for before it. False
  // once they asked for something newer meanwhile, such as an address or a link, whose place it then doesn't take.
  private async keepsTurnAsync(waiting: Promise<void>, isLatest: () => boolean): Promise<boolean> {
    this.requireView();
    NavigationStarts.tell(this);
    await waiting;
    return isLatest();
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

  private follow(event: ViewEvent | null): void {
    if (event instanceof ViewRefusalEvent && event.isRedirect)
      this.choices.refuseRedirect();
    if (event instanceof ViewStateEvent && event.address !== Resources.blankPage)
      this.kept = null;
    if (event instanceof ViewStateEvent)
      this.choices.show(event.address, event.isLoading);
    if (event instanceof ViewLoadFailureEvent)
      this.choices.show(event.address, false);
    if (event !== null)
      event.followIn(this.hearing);
    // Pages goes on to where a refused redirect of an entered address leads, unless the refusal shows.
    if (event instanceof ViewRefusalEvent && event.isRedirect && this.current.state !== PaneState.Refused) {
      this.entered()?.pass();
      this.isPassedEndDue = this.current.state === PaneState.Loading;
    }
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
    this.choices.open(null);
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

  private tellLinkPress(): void {
    NavigationStarts.take(this);
    for (const listener of [...this.linkPressListeners])
      listener();
  }

  private notify(): void {
    for (const listener of [...this.listeners])
      listener(this.current);
  }
}
