/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { type Bookmark, BrowserEvents, BrowserMethods, type ClosedPage, ClosedPageRequest, type HeldPages, type KeptTabGroup, LocalSites, OpenPagesRequest, PageAction, type PageActivity, PageActivityState, type PageClaim,
  PageClosingRequest, PageOpeningRequest, PageRecord, type PageRefusal, PageRefusalCause, PageRequest, type PageShare, PageShareRequest, PageStopRequest, type SearchOpening, SearchRequest, type TypedAddressAnswer, TypedAddressAnswerKind, TypedAddressRequest,
  TypedRedirectRequest } from "@noldova/browser.protocol";
import { QualifiedName, WebViewDownloads, type WebViewNavigation, WebViewNavigationKind, WebViewPane, type WebViewPermission, WebViewPermissionSetting, WebViewZooms } from "@noldova/desktop.protocol";
import { DocumentMarkerTone, DocumentTone, type IDocumentMarker, type IDocumentOptions, type IDocumentStatus, type IWebViewHandle, type IWebViewOpenOptions,
  type IWindowPartContext } from "@noldova/desktop.window";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { AddressRefusal } from "../enums/address-refusal.ts";
import { EntryAnswer } from "../enums/entry-answer.ts";
import { EntryKind } from "../enums/entry-kind.ts";
import { PaneState } from "../enums/pane-state.ts";
import { RefusalCause } from "../enums/refusal-cause.ts";
import { RefusedRequest } from "../enums/refused-request.ts";
import { StartChoice } from "../enums/start-choice.ts";
import { LinkRefusedException } from "../exceptions/link-refused.exception.ts";
import { PageActivityEventMalformedException } from "../exceptions/page-activity-event-malformed.exception.ts";
import { PageInAnotherWindowException } from "../exceptions/page-in-another-window.exception.ts";
import { PageOnOtherWorkspaceException } from "../exceptions/page-on-other-workspace.exception.ts";
import { PageSharesMalformedException } from "../exceptions/page-shares-malformed.exception.ts";
import { PagesInactiveException } from "../exceptions/pages-inactive.exception.ts";
import { SearchTooLongException } from "../exceptions/search-too-long.exception.ts";
import { ShareChangedException } from "../exceptions/share-changed.exception.ts";
import type { TargetChoice } from "../models/target-choice.ts";
import type { TargetRecipient } from "../models/target-recipient.ts";
import type { TargetTab } from "../models/target-tab.ts";
import { WindowTargets } from "./window-targets.ts";
import type { AddressReading } from "../models/address-reading.ts";
import { FileNotice } from "../models/file-notice.ts";
import { OpenTab } from "../models/open-tab.ts";
import { OpenedPage } from "../models/opened-page.ts";
import { OpenerPage } from "../models/opener-page.ts";
import { OpeningPage } from "../models/opening-page.ts";
import { PageCopy } from "../models/page-copy.ts";
import { PageLead } from "../models/page-lead.ts";
import { PagePlace } from "../models/page-place.ts";
import { PageShowing } from "../models/page-showing.ts";
import type { PaneStatus } from "../models/pane-status.ts";
import type { SiteDetail } from "../models/site-detail.ts";
import { PaneTab } from "../models/pane-tab.ts";
import { RefusedPage } from "../models/refused-page.ts";
import { ShownPage } from "../models/shown-page.ts";
import { TypedEntry } from "../models/typed-entry.ts";
import { TypedLoad } from "../models/typed-load.ts";
import type { ViewNewWindowEvent } from "../models/view-new-window-event.ts";
import type { ViewRefusalEvent } from "../models/view-refusal-event.ts";
import { AddressLogins } from "./address-logins.ts";
import { AddressReader } from "./address-reader.ts";
import { AgentPages } from "./agent-pages.ts";
import { BehindTabs } from "./behind-tabs.ts";
import { Bookmarks } from "./bookmarks.ts";
import { ClosedPages } from "./closed-pages.ts";
import { KeptGroups } from "./kept-groups.ts";
import { CompletableSites } from "./completable-sites.ts";
import { DataClearing } from "./data-clearing.ts";
import { Downloads } from "./downloads.ts";
import { EntryReader } from "./entry-reader.ts";
import { EntrySuggester } from "./entry-suggester.ts";
import { NavigationStarts } from "./navigation-starts.ts";
import { OpenTabs } from "./open-tabs.ts";
import { PageAnswers } from "./page-answers.ts";
import { PageBlockings } from "./page-blockings.ts";
import { PageListings } from "./page-listings.ts";
import { PopupSites } from "./popup-sites.ts";
import { SitePermissions } from "./site-permissions.ts";
import { SiteZoomBook } from "./site-zoom-book.ts";
import { SleepingTabs } from "./sleeping-tabs.ts";
import { StartTabs } from "./start-tabs.ts";
import { WindowStart } from "./window-start.ts";

export class Pages {
  private static readonly registry: WeakMap<IWindowPartContext, Pages> = new WeakMap<IWindowPartContext, Pages>();
  private static readonly pageOptions: IDocumentOptions = { imageGlyph: Resources.pageImageGlyph };
  private readonly context: IWindowPartContext;
  private readonly pending: Map<string, PagePlace> = new Map<string, PagePlace>();
  // Pages the person closed here while an agent's call ran on them, until that call ends or the page opens again: a refusal that comes after its
  // tab closed, from a card still waiting, isn't kept.
  private readonly closed: Set<string> = new Set<string>();
  private readonly shown: Map<PaneTab, ShownPage> = new Map<PaneTab, ShownPage>();
  private readonly lastAsked: Map<string, string> = new Map<string, string>();
  private readonly entries: WeakMap<PaneTab, TypedEntry> = new WeakMap<PaneTab, TypedEntry>();
  // The tabs that closed here since each question for tabs to open again went out, until its answer is here.
  private readonly goneSince: Set<Set<string>> = new Set<Set<string>>();
  private readonly typing: WeakMap<PaneTab, TypedLoad> = new WeakMap<PaneTab, TypedLoad>();
  private readonly passing: WeakSet<PaneTab> = new WeakSet<PaneTab>();
  private readonly name: WritableSignal<string | null> = signal(null);
  private readonly current: WritableSignal<ReadonlyMap<string, PageActivity>> = signal(new Map<string, PageActivity>());
  private readonly refused: WritableSignal<ReadonlyMap<string, RefusedPage>> = signal(new Map<string, RefusedPage>());
  private readonly heldElsewhere: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  private readonly sharing: WritableSignal<ReadonlyMap<string, PageShare>> = signal(new Map<string, PageShare>());
  private readonly shownInstances: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  private readonly lastOpened: WritableSignal<OpenedPage | null> = signal(null);
  private readonly opening: Map<string, OpeningPage> = new Map<string, OpeningPage>();
  private readonly showing: Set<PageShowing> = new Set<PageShowing>();
  // The pages opened from a tab an agent acts on, until their first load, which the workspace's sites alone may take.
  private readonly listed: Set<string> = new Set<string>();
  // The tabs the person opened with a search or from the closed ones, whose page takes the focus once its view shows.
  private readonly focusing: Set<string> = new Set<string>();
  // The empty tabs a start opened, which show no favorites.
  private readonly blank: Set<string> = new Set<string>();
  private startupTab: string | null = null;
  private readonly replacements = new Map<string, FileNotice>();
  // The addresses a new tab goes to that hold a user name or a password, until their first load.
  private readonly logins: Map<string, string> = new Map<string, string>();
  private readonly external: Map<string, AddressRefusal | null> = new Map<string, AddressRefusal | null>();
  // The pages opened from the person's own press on a link, until their first load.
  private readonly asked: Set<string> = new Set<string>();
  // The new tabs whose address on this computer or its network the person chose themself, until they go there.
  private readonly chosen: Set<string> = new Set<string>();
  // What led each new tab a page opened to its address, until the tab first loads.
  private readonly leads: Map<string, PageLead> = new Map<string, PageLead>();
  // The tabs that opened for the person's press on a link and haven't shown a page yet, by the page the press was on: one whose link is a file
  // closes again, unless the person typed in its address field.
  private readonly fileTabs: Map<string, string> = new Map<string, string>();
  // The tabs that open as copies of others, until their first load.
  private readonly copies: Map<string, PageCopy> = new Map<string, PageCopy>();
  // The tabs that show nothing now and have a page to come back to: restored ones, and those whose view closed while the tab stayed.
  private readonly unshown: Map<string, PagePlace> = new Map<string, PagePlace>();
  // The pages whose tab was about to move to another window. Noldova Desktop doesn't say whether it did.
  private readonly left: Set<string> = new Set<string>();
  // The address field's list of each tab with a view.
  private readonly suggesters: Map<PaneTab, EntrySuggester> = new Map<PaneTab, EntrySuggester>();
  private readonly firstLoads: Map<PaneTab, () => void> = new Map<PaneTab, () => void>();
  private readonly renamers: Set<() => void> = new Set<() => void>();
  private readonly behind: BehindTabs;
  private readonly agentPages: AgentPages;
  private readonly popupSites: PopupSites;
  private readonly sitePermissions: SitePermissions;
  private readonly stopActivities: () => void;
  private readonly images: Map<string, PagePlace> = new Map<string, PagePlace>();
  private readonly stopClearing: () => void;
  private readonly stopShares: () => void;
  private readonly stopDownloadChoice: () => void;
  private readonly stopZoom: () => void;
  private readonly stopClosing: () => void;
  private readonly stopLeaving: () => void;
  private readonly stopListClosings: readonly (() => void)[];
  private isClosed: boolean = false;
  private hasTabFromElsewhere: boolean = false;
  // The page whose tab closed last in the window, or null when that was the history or the bookmarks.
  private lastClosed: string | null = null;
  private arriving: PageActivity[] | null = null;
  private starting: PaneTab | null = null;
  private startingFirst: PaneTab | null = null;
  private linkTabs: Promise<void> = Promise.resolve();
  // The tabs about to open, as while the runtime part checks a link's address.
  private readonly arrivals: Set<Promise<unknown>> = new Set<Promise<unknown>>();

  public readonly targets: WindowTargets;
  public readonly blockings: PageBlockings;
  public readonly downloads: Downloads;
  public readonly bookmarks: Bookmarks;
  public readonly closedPages: ClosedPages;
  public readonly keptGroups: KeptGroups;
  public readonly completableSites: CompletableSites;
  public readonly listings: PageListings;
  public readonly siteZooms: SiteZoomBook;
  public readonly startTabs: StartTabs;
  public readonly start: WindowStart;
  public readonly appName: Signal<string | null> = this.name.asReadonly();
  public readonly sleeping: SleepingTabs;
  public readonly browserName: Signal<string | null> = computed(() => {
    const name: string | null = this.name();
    return Object.isNull(name) ? null : Resources.formatBrowserName(name, this.context.isBrowserApp);
  });
  public readonly activities: Signal<ReadonlyMap<string, PageActivity>> = this.current.asReadonly();
  public readonly refusals: Signal<ReadonlyMap<string, RefusedPage>> = this.refused.asReadonly();
  public readonly elsewhere: Signal<ReadonlySet<string>> = this.heldElsewhere.asReadonly();
  // The person's tabs shared with an agent session, by the page's instance.
  public readonly shares: Signal<ReadonlyMap<string, PageShare>> = this.sharing.asReadonly();
  // A new object each open, so a tab that couldn't open its page notices it opened again; a page another window held shows through elsewhere.
  public readonly opened: Signal<OpenedPage | null> = this.lastOpened.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.targets = new WindowTargets(context, before => this.updateMarkers(this.sharing(), before));
    this.blockings = new PageBlockings(context);
    this.listings = new PageListings(context, () => this.applyZooms());
    this.siteZooms = new SiteZoomBook(context, () => this.applyZooms());
    this.downloads = new Downloads(context, t => this.pageOf(t), () => this.closeFileTabs());
    this.bookmarks = new Bookmarks(context);
    this.closedPages = new ClosedPages(context);
    this.keptGroups = new KeptGroups(context);
    this.completableSites = new CompletableSites(context);
    this.startTabs = new StartTabs(context, () => this.openInitialTab(), t => this.showUnusedAsync(t), () => this.hasReopenedLastAsync(),
      () => this.settleArrivalsAsync());
    this.start = new WindowStart(context, this);
    this.sleeping = new SleepingTabs(context, () => [...this.shown.keys()], t => this.isInUse(t), (tab, url) => this.putAway(tab, url));
    this.behind = new BehindTabs(t => context.prepareDocument(Resources.pageDocument, t));
    Pages.registry.set(context, this);
    this.agentPages = new AgentPages(context);
    this.popupSites = new PopupSites(context);
    this.sitePermissions = new SitePermissions(context);
    this.stopActivities = context.onEvent(BrowserEvents.pageActivity, t => this.receiveActivity(t));
    this.stopShares = context.onEvent(BrowserEvents.pageShares, t => this.receiveShares(t));
    this.stopClearing = context.onEvent(BrowserEvents.iconsCleared, profile => {
      if (!Object.isString(profile))
        return;
      if (profile === Resources.linkProfile)
        void this.downloads.clearAsync();
      for (const showing of this.showing)
        showing.clearedProfiles.add(profile);
      for (const [instance, place] of this.images) {
        if (place.profileKey !== profile)
          continue;
        place.image = null;
        this.images.delete(instance);
        this.context.updateDocument(Resources.pageDocument, instance, { image: null });
      }
      for (const place of this.unshown.values())
        if (place.profileKey === profile)
          place.image = null;
      for (const suggester of this.suggesters.values())
        suggester.clearImages(t => (this.knownPlace(t)?.profileKey ?? profile) === profile, profile === Resources.linkProfile);
    });
    this.stopDownloadChoice = context.onSettingChanged(Resources.askWhereToSaveSetting, () => this.applyDownloadChoice());
    this.stopZoom = context.onSettingChanged(Resources.pageZoomSetting, () => this.applyZooms());
    this.stopClosing = context.onDocumentClosed(Resources.pageDocument, t => {
      this.lastClosed = t;
      this.forget(t, true);
    });
    this.stopLeaving = context.onDocumentLeaving(Resources.pageDocument, t => this.leaveAsync(t));
    this.stopListClosings = [Resources.historyDocument, Resources.bookmarksDocument].map(t => context.onDocumentClosed(t, () => {
      this.lastClosed = null;
    }));
    void this.readSharesAsync();
    void this.listings.readAsync();
    void this.downloads.readAsync();
    context.requestAsync(BrowserMethods.readAppName, null).then(t => this.receiveAppName(PageAnswers.readAppName(t)))
      .catch((error: unknown) => context.log(Resources.formatNoAppName(error)));
  }

  public static of(context: IWindowPartContext): Pages {
    const pages: Pages | undefined = Pages.registry.get(context);
    if (Object.isUndefined(pages))
      throw new PagesInactiveException(null);
    return pages;
  }

  public async openAsync(profileKey: string, url: string | null, picked: string | null): Promise<string> {
    if (Object.isNull(picked) || this.holds(picked))
      return this.open(profileKey, url, picked);
    const showing: PageShowing = new PageShowing(picked);
    this.showing.add(showing);
    let claim: PageClaim;
    try {
      claim = PageAnswers.readClaim(await this.context.requestAsync(BrowserMethods.claimPage, new PageRequest(picked).toJson()));
    }
    finally {
      this.showing.delete(showing);
    }
    if (!claim.isClaimed)
      throw new PageInAnotherWindowException(picked);
    if (this.isClosed) {
      if (!claim.isHere)
        this.request(BrowserMethods.letGoPage, new PageRequest(picked).toJson(), Resources.formatNotLetGo);
      throw new PagesInactiveException(this.browserName());
    }
    const kept: PageRecord | null = claim.record;
    if (claim.isHere && !Object.isNull(kept) && kept.profileKey !== profileKey)
      throw new PageOnOtherWorkspaceException(picked, profileKey);
    let opened: string;
    try {
      // A page this window restored comes forward as it is, at its kept address, whatever address the run names.
      const restored: PagePlace | null = (Object.isNull(url) || claim.isHere) && kept?.profileKey === profileKey ? Pages.placeOf(kept, showing) : null;
      opened = this.openAt(restored ?? new PagePlace(profileKey, url ?? ""), picked, null, false);
    }
    catch (error) {
      if (!claim.isHere)
        this.request(BrowserMethods.letGoPage, new PageRequest(picked).toJson(), Resources.formatNotLetGo);
      throw error;
    }
    if (!Object.isNull(claim.agentName))
      this.agentPages.noteAgent(picked, claim.agentName);
    this.markElsewhere(picked, false);
    return opened;
  }

  // Desktop reports only the person's closes, so this one forgets the page itself.
  public async closeAsync(profileKey: string, instance: string): Promise<void> {
    const open: readonly string[] | null = await this.context.listOpenDocumentsAsync(Resources.pageDocument);
    if (!open?.includes(instance))
      return;
    const workspace: string | undefined = this.heldPlace(instance)?.profileKey ?? (await this.readAsync(instance))?.profileKey;
    if (this.isClosed)
      throw new PagesInactiveException(this.browserName());
    if (!Object.isUndefined(workspace) && workspace !== profileKey)
      throw new PageOnOtherWorkspaceException(instance, profileKey);
    this.context.closeDocument(Resources.pageDocument, instance);
    this.forget(instance);
  }

  public async reportOpenAsync(): Promise<boolean> {
    let open: readonly string[] | null;
    try {
      open = await this.context.listOpenDocumentsAsync(Resources.pageDocument);
    }
    catch (error) {
      this.context.log(Resources.formatOpenPagesNotRead(error));
      return false;
    }
    if (Object.isNull(open))
      return true;
    for (const instance of open)
      if (open.length === 1 && !this.start.isOver() && this.context.readSetting(Resources.startTabsSetting) === StartChoice.LastTabs)
        this.startupTab = instance;
    const held: HeldPages | null = await this.holdTabsAsync(open);
    this.hasTabFromElsewhere = held?.hasArrived === true;
    return !Object.isNull(held);
  }

  // Tells the runtime part that this window has the tabs, and takes in what it keeps of each. Null when it isn't known or the part closed.
  private async holdTabsAsync(open: readonly string[]): Promise<HeldPages | null> {
    for (const instance of open)
      this.context.updateDocument(Resources.pageDocument, instance, { imageGlyph: Resources.pageImageGlyph });
    let held: HeldPages;
    try {
      // Also without a page, so the runtime part knows that this window has started.
      held = PageAnswers.readHeldPages(await this.context.requestAsync(BrowserMethods.holdPages, new OpenPagesRequest([...open]).toJson()));
    }
    catch (error) {
      this.context.log(Resources.formatOpenPagesNotHeld(error));
      return null;
    }
    if (this.isClosed)
      return null;
    for (const instance of held.refused)
      this.yieldPage(instance);
    const accepted: readonly string[] = open.filter(t => !held.refused.includes(t));
    this.agentPages.openTabs(accepted);
    for (const agent of held.agents)
      this.agentPages.noteAgent(agent.instance, agent.agentName);
    await Promise.all(accepted.filter(t => !this.holds(t)).map(t => this.restoreImageAsync(t)));
    return held;
  }

  // Noldova Desktop shows one tab of a group that moved here, and the window hears nothing of the others.
  private async holdArrivedAsync(): Promise<void> {
    try {
      const open: readonly string[] = await this.context.listOpenDocumentsAsync(Resources.pageDocument) ?? [];
      const unknown: readonly string[] = open.filter(t => !this.agentPages.has(t) && !this.heldElsewhere().has(t));
      if (unknown.length > 0 && !this.isClosed)
        await this.holdTabsAsync(unknown);
    }
    catch (error) {
      this.context.log(Resources.formatOpenPagesNotRead(error));
    }
  }

  // Whether this window began with a tab that moved to it from another window, which is known once the open tabs are reported.
  public get beganWithMovedTab(): boolean {
    return this.hasTabFromElsewhere;
  }

  // The person chose the address when it is one of their bookmarks, visits or sites, or the start page, rather than a link of another app's.
  public openLinkAsync(url: string, isBehind: boolean = false, isChosen: boolean = false): Promise<void> {
    return this.arriveAsync(this.openCheckedLinkAsync(url, isBehind, isChosen));
  }

  public openBrowserLinkAsync(address: string, isStartup: boolean = false, instance?: string): Promise<void> {
    return this.arriveAsync(this.openExternalAsync(address, isStartup, instance));
  }

  public async chooseFileAsync(tab: PaneTab): Promise<void> {
    const status = tab.controller.status;
    if (!this.context.isBrowserApp || !this.shown.has(tab) || this.isHeldByAgent(tab) || status.failureReason !== Resources.closedFile)
      return;
    const file = await tab.view?.chooseBrowserFileAsync?.();
    if (Object.isNullOrUndefined(file) || this.isClosed)
      return;
    await this.arriveAsync(this.openExternalAsync(file.address, false, file.instance, new FileNotice(tab, status, file.address)));
  }

  private async openExternalAsync(address: string, isStartup: boolean, fileInstance?: string, notice?: FileNotice): Promise<void> {
    const isFile = URL.parse(address)?.protocol === Resources.fileProtocol;
    const instance = isFile ? fileInstance : crypto.randomUUID();
    if (Object.isUndefined(instance))
      return;
    const bare: string = AddressLogins.without(address);
    const request = new TypedAddressRequest(Resources.linkProfile, bare, instance);
    if (!this.context.isBrowserApp)
      return;
    let refusal: AddressRefusal | null;
    try {
      const answer = PageAnswers.readTypedAddress(await this.context.requestAsync(BrowserMethods.prepareBrowserLink, request.toJson()));
      if (answer.kind === TypedAddressAnswerKind.Left)
        return;
      refusal = answer.kind === TypedAddressAnswerKind.Refused ? answer.reason : null;
    } catch {
      this.context.log(Resources.externalLinkFailure);
      refusal = AddressRefusal.ExternalLinkFailed;
    }
    if (this.isClosed)
      return;
    this.external.set(instance, refusal);
    if (Object.isNull(refusal))
      this.keepLogin(instance, address);
    const beside = !Object.isUndefined(notice) && this.shown.has(notice.tab) && notice.tab.controller.status === notice.status;
    if (beside && Object.isNull(refusal) && !notice.status.canGoBack && !notice.status.canGoForward)
      this.replacements.set(instance, notice);
    this.openAt(new PagePlace(Resources.linkProfile, Object.isNull(refusal) ? bare : ""), instance, null, false, beside ? notice.tab.id : null);
    if (isStartup && !Object.isNull(this.startupTab))
      await this.closeUnusedAsync(this.startupTab);
  }

  private async closeUnusedAsync(instance: string): Promise<void> {
    const place = this.heldPlace(instance) ?? await this.readAsync(instance);
    if (this.isClosed || this.startupTab !== instance || Object.isNull(place))
      return;
    if (place.profileKey !== Resources.linkProfile || !String.isNullOrEmpty(place.url))
      return;
    if (this.heldElsewhere().has(instance) || this.current().has(instance) || this.shares().has(instance))
      return;
    const shown = this.shownPage(instance);
    if (!Object.isUndefined(shown) && (shown.tab.controller.status.state !== PaneState.Empty || this.isHeldByAgent(shown.tab)))
      return;
    this.closeLast(instance);
  }

  private async openCheckedLinkAsync(url: string, isBehind: boolean, isChosen: boolean): Promise<void> {
    const opensLocal: boolean = this.isOwnLocal(Resources.linkProfile, url);
    const answer: TypedAddressAnswer = PageAnswers.readTypedAddress(await this.context.requestAsync(BrowserMethods.allowTypedAddress,
      new TypedAddressRequest(Resources.linkProfile, this.withoutLogin(Resources.linkProfile, url), null, false, opensLocal).toJson()));
    if (answer.kind === TypedAddressAnswerKind.Refused)
      throw new LinkRefusedException(answer.reason);
    if (this.isClosed)
      throw new PagesInactiveException(this.browserName());
    const instance: string = this.open(Resources.linkProfile, AddressLogins.without(url), null, null, isBehind);
    this.keepLogin(instance, url);
    if (opensLocal)
      this.noteChoice(instance, !isChosen);
  }

  public showHistory(): void {
    this.context.openDocument(Resources.historyDocument, Resources.historyInstance, Resources.historyTitle, { imageGlyph: Resources.historyGlyph });
  }

  public showBookmarks(): void {
    this.context.openDocument(Resources.bookmarksDocument, Resources.bookmarksInstance, Resources.bookmarksTitle, { imageGlyph: Resources.bookmarksGlyph });
  }

  // Keeps the page the tab shows, by its instance. Null when it can't be kept.
  public async bookmarkAsync(instance: string): Promise<Bookmark | null> {
    const page: ShownPage | undefined = [...this.shown.values()].find(t => t.tab.id === instance);
    if (Object.isUndefined(page))
      return null;
    const { url, title } = page.tab.controller.status;
    return this.bookmarks.addPageAsync(url, title, page.place.image);
  }

  // Whether the tab is the person's own browsing, whose pages the history keeps.
  public isOwn(tab: PaneTab): boolean {
    return this.shown.get(tab)?.place.profileKey === Resources.linkProfile;
  }

  public open(profileKey: string, url: string | null, picked: string | null = null, opener: PaneTab | null = null, isBehind: boolean = false): string {
    return this.openAt(new PagePlace(profileKey, url ?? ""), picked, Object.isNull(opener) ? null : new OpenerPage(opener), isBehind);
  }

  private openAt(next: PagePlace, picked: string | null, opener: OpenerPage | null, isBehind: boolean, beside: string | null = null): string {
    const { profileKey, url } = next;
    const instance: string = picked ?? crypto.randomUUID();
    const shown: ShownPage | undefined = this.shownPage(instance);
    const place: PagePlace | undefined = this.heldPlace(instance);
    if (!Object.isUndefined(place)) {
      if (place.profileKey !== profileKey)
        throw new PageOnOtherWorkspaceException(instance, profileKey);
      this.context.openDocument(Resources.pageDocument, instance, Object.isUndefined(shown) ? Resources.formatTabTitle(place.url) : shown.tab.title, Pages.pageOptions);
      return instance;
    }
    this.pending.set(instance, next);
    this.closed.delete(instance);
    try {
      this.context.openDocument(Resources.pageDocument, instance, Resources.formatTabTitle(url),
        Object.isNull(beside) ? this.documentOptions(opener, isBehind) : { ...Pages.pageOptions, after: beside });
    }
    catch (error) {
      this.pending.delete(instance);
      this.external.delete(instance);
      throw error;
    }
    // The tab may close, or the app end, before it's ever drawn, also in front, where the next one may cover it at once, so it's kept as it opens.
    this.remember(instance, next, url);
    this.trackImage(instance, next);
    if (!Object.isNull(opener))
      this.lastAsked.set(opener.instance, instance);
    this.agentPages.openTabs([instance]);
    if (!this.heldElsewhere().has(instance))
      this.lastOpened.set(new OpenedPage(instance));
    if (isBehind)
      this.behind.add(instance);
    return instance;
  }

  public openInitialTab(): string {
    const instance: string = this.open(Resources.linkProfile, null);
    if (!this.start.isOver())
      this.startupTab = instance;
    return instance;
  }

  // A new tab of the person's own that stays empty, without the favorites and the closed tabs.
  public openBlank(): void {
    this.blank.add(this.openInitialTab());
  }

  public isBlank(instance: string): boolean {
    return this.blank.has(instance);
  }

  // Closes a tab from last time that the runtime part put among the closed ones.
  public closeLast(instance: string): void {
    this.context.closeDocument(Resources.pageDocument, instance);
    this.forget(instance);
  }

  public async showAsync(instance: string): Promise<PaneTab | null> {
    const showing: PageShowing = new PageShowing(instance);
    this.showing.add(showing);
    this.behind.noteOpening(instance);
    let tab: PaneTab | null = null;
    try {
      tab = await this.showOnceAsync(instance, showing);
      return tab;
    }
    finally {
      this.showing.delete(showing);
      this.behind.follow(instance, tab);
    }
  }

  private async showOnceAsync(instance: string, showing: PageShowing): Promise<PaneTab | null> {
    const opened: PagePlace | undefined = this.pending.get(instance);
    this.pending.delete(instance);
    const wasAsleep: boolean = this.sleeping.wake(instance);
    if (wasAsleep)
      this.context.updateDocument(Resources.pageDocument, instance, { dimmed: null });
    // The tab moved and came back, or stayed after all, and the runtime part has what its page needs either way.
    const hasLeft: boolean = this.left.has(instance);
    if (hasLeft)
      this.drop(instance);
    // A tab that slept asks for its page as after a restart, so the runtime part knows that its page comes back and is no new visit.
    if (!Object.isUndefined(opened) && !wasAsleep && !hasLeft)
      return await this.openViewAsync(instance, opened, showing);
    await this.start.arranged;
    if (showing.isClosedMeanwhile)
      return null;
    const claim: PageClaim = PageAnswers.readClaim(await this.context.requestAsync(BrowserMethods.claimPage, new PageRequest(instance).toJson()));
    if (showing.isClosedMeanwhile)
      return null;
    if (claim.isClaimed) {
      const isNew: boolean = !this.agentPages.has(instance);
      this.agentPages.openTabs([instance]);
      if (isNew && this.start.isOver())
        void this.holdArrivedAsync();
      if (!Object.isNull(claim.agentName))
        this.agentPages.noteAgent(instance, claim.agentName);
      return await this.openViewAsync(instance, (hasLeft ? undefined : opened) ?? Pages.placeOf(claim.record, showing), showing);
    }
    // A run here may claim the page while its record is read, and then this window holds it.
    if (!Object.isNull(await this.readAsync(instance)) && !showing.isClosedMeanwhile && !this.holds(instance))
      this.markElsewhere(instance, true);
    return null;
  }

  // The person pressed Enter on the address field's text, which is an address or words to search for.
  public enterAsync(tab: PaneTab, text: string): Promise<EntryAnswer> {
    return EntryReader.read(text, this.localOrigins).kind === EntryKind.Search ? this.searchAsync(tab, text.trim()) : this.goToAsync(tab, text);
  }

  // Searches only in a tab of the person's own that no agent acts in, and otherwise in a new one beside it, so no agent reads the words.
  public searchAsync(tab: PaneTab, words: string): Promise<EntryAnswer> {
    return this.raceEntryAsync(tab, (_place, entry) => this.searchOnceAsync(tab, entry, words));
  }

  public goToAsync(tab: PaneTab, text: string, isPressed: boolean = false): Promise<EntryAnswer> {
    return this.raceEntryAsync(tab, (place, entry) => this.goAsync(tab, place, entry, text, isPressed));
  }

  public suggesterFor(tab: PaneTab): EntrySuggester {
    const suggester: EntrySuggester = new EntrySuggester(this.context, [new OpenTabs(() => this.tabsBeside(tab)), this.bookmarks], () => this.searchesBeside(tab), this.completableSites);
    this.suggesters.set(tab, suggester);
    return suggester;
  }

  public findTab(view: string): PaneTab | null {
    return [...this.shown.keys()].find(t => t.view?.id === view) ?? null;
  }

  // Whether an agent uses the tab, also between two of its calls, or may.
  public isWithAgent(tab: PaneTab): boolean {
    return this.current().has(tab.id) || this.isHeldByAgent(tab);
  }

  public showTab(instance: string): void {
    const title: string | undefined = this.shownPage(instance)?.tab.title ?? this.waitingPlaces().get(instance)?.name;
    if (!Object.isUndefined(title))
      this.context.openDocument(Resources.pageDocument, instance, title, Pages.pageOptions);
  }

  // A tab of the person's own that came back without ever having gone anywhere; its page opens as the tab shows.
  private async showUnusedAsync(instances: readonly string[]): Promise<boolean> {
    const records: readonly (PageRecord | null)[] = await Promise.all(instances.map(t => this.readAsync(t)));
    // The person may have closed one while the records were read, and opening it would bring it back.
    const open: readonly string[] = await this.context.listOpenDocumentsAsync(Resources.pageDocument) ?? [];
    const unused: PageRecord | null | undefined = records.find(t =>
      t?.profileKey === Resources.linkProfile && String.isNullOrEmpty(t.url) && open.includes(t.instance) && !this.heldElsewhere().has(t.instance));
    if (Object.isUndefined(unused) || Object.isNull(unused) || this.isClosed)
      return false;
    this.context.openDocument(Resources.pageDocument, unused.instance, Resources.newTab, Pages.pageOptions);
    this.startupTab = unused.instance;
    return true;
  }

  // The person typed in the tab's address field, so the tab stays whatever its link leads to, and the focus stays with them.
  public keepFileTab(instance: string): void {
    this.clearStartupTab(instance);
    this.focusing.delete(instance);
    this.fileTabs.delete(instance);
  }

  private clearStartupTab(instance: string): void {
    if (this.startupTab === instance)
      this.startupTab = null;
  }

  // A search a command runs, always in a new tab of the person's own.
  public searchInNewTabAsync(words: string): Promise<string> {
    return this.arriveAsync(this.openNewSearchAsync(words));
  }

  private async openNewSearchAsync(words: string): Promise<string> {
    const instance: string = crypto.randomUUID();
    const { url }: SearchOpening = PageAnswers.readSearchOpening(await this.context.requestAsync(BrowserMethods.openSearch, new SearchRequest(words, instance).toJson()));
    if (this.isClosed)
      throw new PagesInactiveException(this.browserName());
    if (Object.isNull(url))
      throw new SearchTooLongException();
    this.open(Resources.linkProfile, url, instance);
    this.focusing.add(instance);
    return instance;
  }

  // Whether the page still has to take the focus for the person's search or for the closed tab they opened again.
  public takeFocus(instance: string): boolean {
    return this.focusing.delete(instance);
  }

  // Whether the page opened with an address, rather than for the person to type one.
  public hasAddress(tab: PaneTab): boolean {
    return !String.isNullOrEmpty(this.shown.get(tab)?.place.url ?? "");
  }

  private async raceEntryAsync(tab: PaneTab, go: (place: PagePlace, entry: TypedEntry) => Promise<EntryAnswer>): Promise<EntryAnswer> {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    if (Object.isUndefined(place) || tab.controller.status.state === PaneState.Unavailable)
      return EntryAnswer.Stayed;
    this.clearStartupTab(tab.id);
    NavigationStarts.take(tab.controller);
    const typing: TypedLoad | undefined = this.typing.get(tab);
    if (tab.controller.dropUnanswered() && !Object.isUndefined(typing))
      this.leaveTyping(tab, place, typing);
    const entry: TypedEntry = new TypedEntry();
    this.entries.set(tab, entry);
    let isAnswered: boolean = false;
    const going: Promise<EntryAnswer> = go(place, entry).finally(() => {
      isAnswered = true;
    });
    return Promise.race([going, entry.left.then(answer => {
      if (!isAnswered)
        going.catch((error: unknown) => this.context.log(Resources.formatLeftEntryFailed(error)));
      return answer;
    })]);
  }

  // The tab's entry whose address the pane wasn't sent to yet.
  private findUnopened(tab: PaneTab): TypedEntry | undefined {
    const entry: TypedEntry | undefined = this.entries.get(tab);
    return this.typing.get(tab)?.entry === entry ? undefined : entry;
  }

  public leaveEntry(tab: PaneTab): void {
    this.entries.get(tab)?.end();
    this.entries.delete(tab);
  }

  // A navigation Noldova Desktop refuses here, as once an agent's call started in the tab meanwhile, goes to a new tab too.
  private async searchOnceAsync(tab: PaneTab, entry: TypedEntry, words: string): Promise<EntryAnswer> {
    let opening: SearchOpening;
    try {
      opening = PageAnswers.readSearchOpening(await this.context.requestAsync(BrowserMethods.openSearch, new SearchRequest(words, tab.id).toJson()));
    }
    catch (error) {
      if (this.isLatest(tab, entry))
        tab.controller.refuseAddress(AddressRefusal.SearchFailed);
      throw error;
    }
    if (!this.isLatest(tab, entry))
      return EntryAnswer.Stayed;
    if (Object.isNull(opening.url)) {
      tab.controller.refuseAddress(AddressRefusal.SearchTooLong);
      return EntryAnswer.Stayed;
    }
    if (!opening.opensTab && !this.isCalledOn(tab.id) && !this.searchesBeside(tab)) {
      entry.awaitAnswer();
      const { kind }: WebViewNavigation = await this.navigateOwnAsync(tab, opening.url, false, false, opening.url);
      if (!this.isLatest(tab, entry))
        return EntryAnswer.Stayed;
      if (kind === WebViewNavigationKind.Started)
        return EntryAnswer.Gone;
      // A load that came although the search's own didn't start is another navigation's, which the person left the search for.
      if (entry.hasLoaded) {
        this.leaveEntry(tab);
        return EntryAnswer.Left;
      }
    }
    this.openSearch(tab, opening.url);
    return EntryAnswer.Left;
  }

  private openSearch(tab: PaneTab, url: string): void {
    // Right beside the tab the person searched from, before the ones that opened from it.
    this.lastAsked.delete(tab.id);
    this.focusing.add(this.open(Resources.linkProfile, url, null, tab));
  }

  private isLatest(tab: PaneTab, entry: TypedEntry): boolean {
    return this.shown.has(tab) && tab.controller.status.state !== PaneState.Unavailable && this.entries.get(tab) === entry;
  }

  public get localOrigins(): readonly string[] {
    return LocalSites.read(String(this.context.readSetting(Resources.localSitesSetting))).origins;
  }

  // Whether an address on this computer or its network opens in a tab of the person's own without Settings naming its site, as in an app that is a
  // browser. The runtime part hears that the person asked for it, and Noldova Desktop holds to what the app may open.
  private isOwnLocal(profileKey: string, url: string): boolean {
    return this.context.isBrowserApp && profileKey === Resources.linkProfile && Resources.isLocalAddress(url) && !this.localOrigins.includes(new URL(url).origin);
  }

  // The address as the runtime part gets it: a user name and a password in it go to Noldova Desktop alone, where the app takes them.
  private withoutLogin(profileKey: string, url: string): string {
    return this.context.isBrowserApp && profileKey === Resources.linkProfile ? AddressLogins.without(url) : url;
  }

  // Until the tab's first load, in memory alone.
  private keepLogin(instance: string, url: string): void {
    if (AddressLogins.holds(url))
      this.logins.set(instance, url);
  }

  // Whether the runtime part answers a search in the tab with a new one: a tab of an app's workspace, or one held to its sites by an agent that
  // still has it, or has the tab it came from.
  private searchesBeside(tab: PaneTab): boolean {
    return this.shown.get(tab)?.place.profileKey !== Resources.linkProfile || this.isHeldByAgent(tab);
  }

  private isHeldByAgent(tab: PaneTab): boolean {
    const holders: readonly string[] = this.listings.isHeld(tab.id) ? [tab.id] : this.listings.isListed(tab.id) ? this.listings.held : [];
    return holders.some(t => this.isCalledOn(t) || this.shares().has(t) || !Object.isNull(this.targets.tabs().get(t)?.recipient ?? null));
  }

  private async goAsync(tab: PaneTab, place: PagePlace, entry: TypedEntry, text: string, isPressed: boolean): Promise<EntryAnswer> {
    const isLatest = (): boolean => this.isLatest(tab, entry);
    const reading: AddressReading = AddressReader.read(text, this.localOrigins);
    if (!Object.isNull(reading.refusal)) {
      tab.controller.refuseAddress(reading.refusal);
      return EntryAnswer.Stayed;
    }
    const address: string = this.withoutLogin(place.profileKey, reading.address);
    const opensLocal: boolean = !isPressed && this.isOwnLocal(place.profileKey, address);
    let answer: TypedAddressAnswer;
    try {
      answer = PageAnswers.readTypedAddress(await this.context.requestAsync(BrowserMethods.allowTypedAddress,
        new TypedAddressRequest(place.profileKey, address, tab.id, isPressed, opensLocal).toJson()));
    } catch (error: unknown) {
      if (isLatest())
        tab.controller.refuseAddress(AddressRefusal.Failed);
      throw error;
    }
    if (!isLatest())
      return EntryAnswer.Stayed;
    if (answer.kind === TypedAddressAnswerKind.Left) {
      this.leaveEntry(tab);
      return EntryAnswer.Left;
    }
    if (answer.kind === TypedAddressAnswerKind.Refused) {
      tab.controller.refuseAddress(answer.reason, new URL(address).origin);
      return EntryAnswer.Stayed;
    }
    // A link on a page an agent has controlled is no address of the person's own.
    const typing: TypedLoad = new TypedLoad(entry, isPressed && this.listings.keepsAsking(tab.id, place.profileKey), isPressed ? null : address);
    this.typing.set(tab, typing);
    const isWanted: () => boolean = NavigationStarts.watchRequests(tab.controller);
    let navigation: WebViewNavigation | null = null;
    try {
      typing.start(address, tab.controller.status);
      navigation = await this.navigateOwnAsync(tab, reading.address, opensLocal, typing.keepsAsking, typing.address);
    }
    finally {
      this.endGoing(tab, place, typing, navigation);
    }
    if (!isLatest())
      return EntryAnswer.Stayed;
    if (navigation.kind === WebViewNavigationKind.Started)
      return EntryAnswer.Gone;
    // The person pressed a link meanwhile, so the pane doesn't show the refusal and the field follows the page again.
    if (!isWanted()) {
      this.leaveEntry(tab);
      return EntryAnswer.Left;
    }
    // A navigation Noldova Desktop doesn't start leaves the typed text in the field, marked by the refusal, for the person to correct.
    return EntryAnswer.Refused;
  }

  // A link the person opens from the page's menu, behind the page, as their own press with Ctrl or Cmd does.
  public openPressed(tab: PaneTab, url: string): void {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    if (!Object.isUndefined(place))
      this.openLinkTab(tab, place, url, true, Pages.leadOf(tab));
  }

  // The page chose a picture's address and the person doesn't see it, so its site joins nothing.
  public openPicture(tab: PaneTab, url: string): void {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    if (!Object.isUndefined(place))
      this.openWindow(tab, place, url, Pages.leadOf(tab), true);
  }

  public openPopup(tab: PaneTab, url: string): void {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    const { popup } = tab.controller.status;
    if (!Object.isUndefined(place))
      this.openWindow(tab, place, url, popup?.address === url ? new PageLead(popup.origin, popup.form) : Pages.leadOf(tab));
    tab.controller.dismissPopup();
  }

  public allowPopups(tab: PaneTab, url: string): void {
    this.popupSites.allowAsync(tab.controller.status.url).catch((error: unknown) => {
      this.context.log(Resources.formatPopupsNotAllowed(error));
      tab.controller.refuseRequest(RefusedRequest.PopupSites);
    });
    this.openPopup(tab, url);
  }

  // The person allows the site a pop-up of the tab was closed for, as if they typed its address, though the tab itself stays where it is.
  // The notice stands until the site is allowed, so the press that opens the pop-up again finds it so.
  public async allowSiteAsync(tab: PaneTab, origin: string): Promise<void> {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    if (Object.isUndefined(place))
      return;
    // The answer is for the notice the person pressed, not for a later one, even of the same site.
    const names = (status: PaneStatus): boolean => status.refusedRequest === RefusedRequest.PopupSite && status.refusedTarget === origin;
    let stands: boolean = names(tab.controller.status);
    const stopFollowing: () => void = tab.controller.onChange(status => {
      stands &&= names(status);
    });
    let answer: TypedAddressAnswer;
    try {
      answer = PageAnswers.readTypedAddress(await this.context.requestAsync(BrowserMethods.allowTypedAddress, new TypedAddressRequest(place.profileKey, origin).toJson()));
    } catch (error: unknown) {
      if (stands)
        tab.controller.refuseAddress(AddressRefusal.Failed);
      throw error;
    } finally {
      stopFollowing();
    }
    if (!stands)
      return;
    if (answer.kind === TypedAddressAnswerKind.Refused)
      tab.controller.refuseAddress(answer.reason);
    else
      tab.controller.dismissRequest();
  }

  // The page loads again for the change to reach what it already loaded or left out.
  public async turnBlockingAsync(tab: PaneTab, isOn: boolean): Promise<void> {
    const reloadAsync: () => Promise<void> = this.followSetting(tab);
    try {
      await this.blockings.turnAsync(Resources.unblockedSitesSetting, tab.controller.status.url, isOn);
    }
    catch (error) {
      this.context.log(Resources.formatBlockingNotTurned(error));
      tab.controller.refuseRequest(RefusedRequest.UnblockedSites);
      return;
    }
    await reloadAsync();
  }

  // The runtime part answers once the page's view has the choice, so the load after it goes by that.
  public async turnTrackingAsync(tab: PaneTab, isOn: boolean): Promise<void> {
    const reloadAsync: () => Promise<void> = this.followSetting(tab);
    try {
      await this.blockings.turnAsync(Resources.trackingSitesSetting, tab.controller.status.url, isOn);
    }
    catch (error) {
      this.context.log(Resources.formatTrackingNotTurned(error));
      tab.controller.refuseRequest(RefusedRequest.TrackingSites);
      return;
    }
    await this.context.requestAsync(BrowserMethods.readyPage, new PageRequest(tab.id).toJson())
      .catch((error: unknown) => this.context.log(Resources.formatTrackingNotReady(error)));
    await reloadAsync();
  }

  public readPermissionsAsync(tab: PaneTab | null): Promise<readonly SiteDetail[]> {
    const place: PagePlace | undefined = Object.isNull(tab) ? undefined : this.shown.get(tab)?.place;
    const url: string = tab?.controller.status.url ?? "";
    return Object.isUndefined(place) || !SitePermissions.canAsk(url) ? Promise.resolve([]) : this.sitePermissions.readAsync(place.profileKey, url);
  }

  // A page sees a new choice once it loads again, which Noldova Desktop has already seen to when it ended the page's camera or microphone. The choice is for the site its row was read for, so nothing is kept once the tab shows another one.
  public async choosePermissionAsync(tab: PaneTab | null, detail: SiteDetail): Promise<void> {
    const place: PagePlace | undefined = Object.isNull(tab) ? undefined : this.shown.get(tab)?.place;
    if (Object.isNull(tab) || Object.isUndefined(place) || this.isCalledOn(tab.id) || !Pages.shows(tab, detail.origin))
      return;
    const reloadAsync: () => Promise<void> = this.followSetting(tab);
    const hasEnded: () => boolean = tab.permissions.watchEnds();
    const isKept: boolean = await this.sitePermissions.setAsync(place.profileKey, detail);
    if (!Pages.shows(tab, detail.origin))
      return;
    if (!isKept) {
      tab.controller.refuseRequest(RefusedRequest.SitePermissions);
      return;
    }
    if (detail.setting === WebViewPermissionSetting.Allow) {
      await reloadAsync();
      return;
    }
    if (hasEnded())
      return;
    tab.permissions.takeBack(detail.origin, detail.permission);
    const mayStillUse: () => boolean = () => Pages.shows(tab, detail.origin) && tab.permissions.used().includes(detail.permission);
    // Only a new document ends a camera or a microphone the page may still use, so this reload also takes the place of what the person asked for meanwhile.
    await (mayStillUse() ? NavigationStarts.startBy(tab.controller, mayStillUse, () => tab.controller.reloadAsync()) : reloadAsync());
  }

  public keepsAsking(tab: PaneTab): boolean {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    return !Object.isUndefined(place) && this.listings.keepsAsking(tab.id, place.profileKey);
  }

  public openNew(tab: PaneTab): void {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    try {
      if (!Object.isUndefined(place) && Pages.showsView(tab))
        this.open(place.profileKey, null);
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }

  // Whether a command's arguments name a tab with a page, or none, for the one with the focus.
  public static isPageTab(commandArguments: JsonValue): boolean {
    return Object.isNull(commandArguments) || !Object.isNull(Pages.instanceOf(commandArguments));
  }

  public canOpenBeside(commandArguments: JsonValue): boolean {
    const instance: string | null = Pages.besideOf(commandArguments);
    return Object.isNull(instance) ? this.context.isBrowserApp : this.shownInstances().has(instance);
  }

  // In an app that is a browser, a new tab needs no page to stand beside, as in a window without a tab or from the history.
  public openBeside(commandArguments: JsonValue): void {
    const instance: string | null = Pages.besideOf(commandArguments);
    if (Object.isNull(instance) && this.context.isBrowserApp) {
      this.openOwn();
      return;
    }
    const tab: PaneTab | undefined = [...this.shown.keys()].find(t => t.id === instance);
    if (!Object.isUndefined(tab))
      this.openNew(tab);
  }

  // Right after the tab the arguments name, also one that has not been looked at yet, so it joins that tab's group.
  public openAfter(commandArguments: JsonValue): void {
    const instance: string | null = Pages.instanceOf(commandArguments);
    try {
      this.openAt(new PagePlace(Resources.linkProfile, ""), null, null, false, instance);
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }

  // The person's own new tab, as the + opens it.
  public openOwn(): void {
    try {
      this.open(Resources.linkProfile, null);
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }

  // The key works in a tab of any workspace, though only the person's own tabs come back.
  public canReopenBeside(commandArguments: JsonValue): boolean {
    return this.closedPages.pages().length > 0 && this.canOpenBeside(commandArguments);
  }

  // Opens a closed tab again, or the one closed last for null, under a new instance. It takes the place of the given tab when that still has no page.
  public reopenAsync(instance: string | null, empty: PaneTab | null = null): Promise<void> {
    return this.arriveAsync(this.reopenClosedAsync(instance, empty));
  }

  // Opens one page of a kept group, which keeps it.
  public openKeptPageAsync(instance: string, empty: PaneTab | null = null): Promise<void> {
    return this.arriveAsync(this.reopenClosedAsync(instance, empty, BrowserMethods.openTabGroupPage));
  }

  private async reopenClosedAsync(instance: string | null, empty: PaneTab | null, method: string = BrowserMethods.reopenClosedPage): Promise<void> {
    const besideOf: () => string | null = this.followEmpty(empty);
    const page: ClosedPage | null = await this.receiveAsync(async () => PageAnswers.readClosedPage(await this.context.requestAsync(method, new ClosedPageRequest(instance).toJson())), t => [t]);
    // The runtime part has it no more, so what this window shows of it is out of date.
    if (Object.isNull(page)) {
      await Promise.all([this.closedPages.readAsync(), this.keptGroups.readAsync()]);
      return;
    }
    const replaced: string | null = this.unusedOf(empty);
    this.openClosed(page, besideOf());
    this.closeReplaced(replaced);
  }

  // A tab that closed here while the answer was on its way lost its marks with it, so the runtime part is asked again and gives it a new instance.
  private async receiveAsync<T>(ask: () => Promise<T | null>, pagesOf: (answer: T) => readonly ClosedPage[]): Promise<T | null> {
    const gone: Set<string> = new Set<string>();
    this.goneSince.add(gone);
    try {
      let answer: T | null = await ask();
      while (!Object.isNull(answer) && pagesOf(answer).some(t => gone.has(t.instance))) {
        gone.clear();
        answer = await ask();
      }
      return answer;
    }
    finally {
      this.goneSince.delete(gone);
    }
  }

  private noteGone(instance: string): void {
    for (const gone of this.goneSince)
      gone.add(instance);
  }

  // The id of the tab when another may take its place: it shows no page and never was asked for one, no agent acts in it and the person typed nothing there.
  private unusedOf(tab: PaneTab | null): string | null {
    if (Object.isNull(tab) || !this.shown.has(tab) || tab.controller.status.state !== PaneState.Empty || tab.hasDraft())
      return null;
    return !NavigationStarts.isUntouched(tab.controller) || this.firstLoads.has(tab) || !Object.isNull(tab.startAddress()) || this.isCalledOn(tab.id) ? null : tab.id;
  }

  // Where what the person opens from an empty tab goes, right beside that tab, also once they use it. Null for another tab, and when it closed meanwhile.
  private followEmpty(tab: PaneTab | null): () => string | null {
    const empty: PaneTab | null = tab?.controller.status.state === PaneState.Empty ? tab : null;
    return () => Object.isNull(empty) || !this.shown.has(empty) ? null : empty.id;
  }

  private closeReplaced(instance: string | null): void {
    if (Object.isNull(instance))
      return;
    this.context.closeDocument(Resources.pageDocument, instance);
    this.forget(instance);
  }

  // Whether the tab is open in this window, also when nobody has looked at it yet.
  private isOpenHere(instance: string): boolean {
    return !Object.isUndefined(this.heldPlace(instance)) || this.unshown.has(instance);
  }

  // Opens a kept group again, with its tabs in their order and the first one shown. It takes the place of the given tab when that still has no page.
  // A tab that an earlier try opened stays as it is by now.
  public reopenGroupAsync(id: string, empty: PaneTab | null = null): Promise<void> {
    return this.arriveAsync(this.reopenKeptGroupAsync(id, empty));
  }

  private async reopenKeptGroupAsync(id: string, empty: PaneTab | null): Promise<void> {
    const besideOf: () => string | null = this.followEmpty(empty);
    // Also those the window has open without knowing their pages yet.
    const open: Set<string> = new Set<string>();
    const group: KeptTabGroup | null = await this.receiveAsync(async () => {
      const answer: KeptTabGroup | null = await this.keptGroups.takeAsync(id);
      open.clear();
      for (const instance of await this.context.listOpenDocumentsAsync(Resources.pageDocument) ?? [])
        open.add(instance);
      return answer;
    }, t => t.pages);
    if (Object.isNull(group))
      return await this.keptGroups.readAsync();
    const replaced: string | null = this.unusedOf(empty);
    const fresh: ReadonlySet<ClosedPage> = new Set<ClosedPage>(group.pages.filter(t => !open.has(t.instance) && !this.isOpenHere(t.instance)));
    let beside: string | null = besideOf();
    for (const page of group.pages) {
      if (fresh.has(page))
        this.openClosed(page, beside);
      beside = page.instance;
    }
    // Only the page that shows takes the focus.
    for (const { instance } of group.pages.slice(1))
      this.focusing.delete(instance);
    this.context.openTabGroup(Resources.pageDocument, { name: group.name, color: group.color, instances: group.pages.map(t => t.instance) });
    for (const first of group.pages.slice(0, 1))
      this.showTab(first.instance);
    for (const { instance, url, title } of fresh)
      this.context.updateDocument(Resources.pageDocument, instance, { title: String.isNullOrEmpty(title) ? Resources.formatTabTitle(url) : title });
    // At once, while nobody can have used it.
    this.closeReplaced(replaced);
    await this.keptGroups.finishAsync(id);
  }

  // Whether the tab shows a page, or has one to come back to.
  public canDuplicate(commandArguments: JsonValue): boolean {
    const instance: string | null = Pages.copiedOf(commandArguments);
    if (Object.isNull(instance) || this.heldElsewhere().has(instance))
      return false;
    const shown: ShownPage | undefined = this.shownPage(instance);
    return Object.isUndefined(shown) ? this.unshown.has(instance) : !Object.isNull(shown.tab.view) && !String.isNullOrEmpty(shown.tab.controller.status.url);
  }

  // Opens a copy of the tab right beside it, with its history, scroll position and form text. The new tab loads the page itself, and the first one stays as it is.
  public async duplicateAsync(commandArguments: JsonValue): Promise<void> {
    const instance: string | null = Pages.copiedOf(commandArguments);
    if (!Object.isNull(instance))
      await this.arriveAsync(this.copyAsync(instance));
  }

  private async copyAsync(source: string): Promise<void> {
    const shown: ShownPage | undefined = this.shownPage(source);
    const place: PagePlace | null = Object.isUndefined(shown) ? Pages.placeOf(await this.readAsync(source), new PageShowing(source)) : Pages.placeNow(shown);
    if (Object.isNull(place) || String.isNullOrEmpty(place.url))
      return;
    const instance: string = crypto.randomUUID();
    const copy: PageCopy = new PageCopy(source, shown?.tab.view?.id ?? null, this.listings.keepsAsking(source, place.profileKey));
    await this.noteOpeningAsync(instance, source);
    if (this.isClosed)
      throw new PagesInactiveException(this.browserName());
    this.copies.set(instance, copy);
    // The person asks for the page here, as they did for the first tab's, also for one on this computer or its network, unless a page led the first tab there.
    if (!place.isLed && this.isOwnLocal(place.profileKey, place.url))
      this.chosen.add(instance);
    try {
      this.openAt(place, instance, null, false, source);
      this.focusing.add(instance);
    }
    catch (error) {
      this.copies.delete(instance);
      this.chosen.delete(instance);
      throw error;
    }
  }

  // Keeps the tab that closed last here for the app's next start, since the window closes with it. When that was the history or the bookmarks, none comes back, not even
  // one kept as the window was about to close before.
  public async keepLastAsync(): Promise<void> {
    await this.context.requestAsync(BrowserMethods.keepLastPage, new ClosedPageRequest(this.lastClosed).toJson());
  }

  private async arriveAsync<T>(arrival: Promise<T>): Promise<T> {
    this.arrivals.add(arrival);
    try {
      return await arrival;
    }
    finally {
      this.arrivals.delete(arrival);
    }
  }

  private async settleArrivalsAsync(): Promise<void> {
    while (this.arrivals.size > 0)
      await Promise.allSettled([...this.arrivals]);
  }

  private async hasReopenedLastAsync(): Promise<boolean> {
    const page: ClosedPage | null = PageAnswers.readClosedPage(await this.context.requestAsync(BrowserMethods.reopenLastPage, null));
    if (!Object.isNull(page))
      this.openClosed(page);
    return !Object.isNull(page);
  }

  // Right beside the given tab, or after all others for null.
  private openClosed(page: ClosedPage, beside: string | null = null): void {
    try {
      if (this.isClosed)
        throw new PagesInactiveException(this.browserName());
      this.openAt(new PagePlace(Resources.linkProfile, page.url, page.image, page.title, true, null, page.isLed), page.instance, null, false, beside);
      this.focusing.add(page.instance);
    }
    catch (error) {
      // The runtime part has the tab as open by now, so it closes again, which puts it back into the list and drops its mark.
      this.noteGone(page.instance);
      this.request(BrowserMethods.rememberPage, new PageRecord(page.instance, Resources.linkProfile, page.url, page.image ?? undefined, undefined, page.isLed).toJson(), Resources.formatNotKept);
      this.request(BrowserMethods.forgetPage, new PageClosingRequest(page.instance, page.title).toJson(), Resources.formatNotKept);
      throw error;
    }
  }

  // Null for a tab that was let go of.
  public clearingFor(tab: PaneTab): DataClearing | null {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    return Object.isUndefined(place) ? null : new DataClearing(this.context, place.profileKey);
  }

  public stop(instance: string, isTakingOver: boolean): void {
    this.context.requestAsync(BrowserMethods.stopPage, new PageStopRequest(instance, isTakingOver).toJson()).catch((error: unknown) => this.context.log(Resources.formatNotStopped(error)));
  }

  public share(instance: string, session: string, agentName: string): void {
    this.request(BrowserMethods.sharePage, new PageShareRequest(instance, session, agentName).toJson(), Resources.formatNotShared);
  }

  public async changeTargetAsync(tab: TargetTab, choice: TargetChoice): Promise<void> {
    try {
      await this.context.requestAsync(BrowserMethods.sharePageWithTarget, { ...tab.toJson(), targetId: choice.targetId, targetLabel: choice.targetLabel });
    }
    catch (error) {
      this.context.log(Resources.formatNotShared(error));
    }
    await this.targets.refreshAsync();
  }

  public async stopSharingAsync(instance: string, shown: PageShare | TargetRecipient | null): Promise<boolean> {
    try {
      if (Object.isNull(shown))
        throw new ShareChangedException();
      let initial = this.stopRequest(instance);
      if (!Pages.matchesShare(initial, shown)) {
        if (!await this.targets.refreshAsync())
          throw new ShareChangedException();
        initial = this.stopRequest(instance);
        if (!Pages.matchesShare(initial, shown))
          throw new ShareChangedException();
      }
      if (await this.sendStopAsync(initial))
        return true;
      const refreshed = this.stopRequest(instance);
      if (!Pages.matchesShare(refreshed, shown) || !await this.sendStopAsync(refreshed))
        throw new ShareChangedException();
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatSharingNotStopped(error));
      return false;
    }
  }

  public stopAction(instance: string): (() => Promise<void>) | null {
    const request = this.stopRequest(instance);
    if (Object.isNull(request))
      return null;
    return async () => {
      if (!await this.sendStopAsync(request))
        throw new ShareChangedException();
    };
  }

  private stopRequest(instance: string): JsonObject | null {
    const tab = this.targets.tabs().get(instance);
    if (Object.isUndefined(tab))
      return null;
    if (!Object.isNull(tab.recipient))
      return { ...tab.toJson(), shareId: tab.recipient.shareId };
    const session = this.shares().get(instance)?.session;
    return Object.isUndefined(session) ? null : { ...tab.toJson(), session };
  }

  private static matchesShare(request: JsonObject | null, shown: PageShare | TargetRecipient): request is JsonObject {
    return !Object.isNull(request) && ("session" in shown ? request["session"] === shown.session : request["shareId"] === shown.shareId);
  }

  private async sendStopAsync(request: JsonObject): Promise<boolean> {
    let result: JsonValue;
    try {
      result = await this.context.requestAsync(BrowserMethods.stopTargetShare, request);
    }
    finally {
      await this.targets.refreshAsync();
    }
    if (!PageAnswers.isObject(result) || (result["outcome"] !== "stopped" && result["outcome"] !== "stale"))
      throw new ShareChangedException();
    return result["outcome"] === "stopped";
  }

  public canShare(instance: string): boolean {
    return [...this.shown].some(([tab, page]) => tab.id === instance && page.place.profileKey === Resources.linkProfile);
  }

  public async readSharesAsync(): Promise<boolean> {
    try {
      const before = this.sharing();
      const shares = PageAnswers.readShares(await this.context.requestAsync(BrowserMethods.readShares, null));
      if (this.sharing() === before)
        this.showShares(shares);
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatSharesNotRead(error));
      return false;
    }
  }

  public release(tab: PaneTab): void {
    this.letGo(tab);
    tab.controller.close();
  }

  // A tab that sleeps left this window or ended here, so another one brings its page back from what the runtime part keeps.
  public releaseAsleep(instance: string): void {
    if (this.sleeping.wake(instance))
      this.pending.delete(instance);
    this.dropMoved();
  }

  // Whether the page an app opened here still waits for its tab to show it.
  public isWaiting(instance: string): boolean {
    return this.pending.has(instance);
  }

  public noteView(instance: string, isInView: boolean): void {
    if (isInView)
      this.behind.noteSeen(instance);
    this.sleeping.noteView(instance, isInView);
  }

  // Whether the tab still shows its page, rather than one that closed since.
  public isShown(tab: PaneTab): boolean {
    return this.shown.has(tab);
  }

  public close(): void {
    this.isClosed = true;
    Pages.registry.delete(this.context);
    for (const cancel of this.firstLoads.values())
      cancel();
    this.firstLoads.clear();
    this.pending.clear();
    this.closed.clear();
    this.stopActivities();
    this.stopShares();
    this.stopClearing();
    this.images.clear();
    this.targets.close();
    this.blockings.close();
    this.listings.close();
    this.siteZooms.close();
    this.downloads.close();
    this.bookmarks.close();
    this.closedPages.close();
    this.keptGroups.close();
    this.completableSites.close();
    this.startTabs.close();
    this.start.close();
    this.sleeping.close();
    this.behind.close();
    this.fileTabs.clear();
    this.stopDownloadChoice();
    this.stopZoom();
    this.stopClosing();
    this.stopLeaving();
    for (const stop of this.stopListClosings)
      stop();
    this.current.set(new Map<string, PageActivity>());
    this.sharing.set(new Map<string, PageShare>());
    this.refused.set(new Map<string, RefusedPage>());
  }

  public async readActivitiesAsync(): Promise<boolean> {
    const arrived: PageActivity[] = [];
    this.arriving = arrived;
    let next: ReadonlyMap<string, PageActivity> = new Map<string, PageActivity>();
    let isRead: boolean = true;
    try {
      next = new Map<string, PageActivity>(PageAnswers.readActivities(await this.context.requestAsync(BrowserMethods.readActivities, null)).map(t => [t.instance, t]));
      for (const activity of next.values())
        this.agentPages.noteAgent(activity.instance, activity.agentName);
    }
    catch (error) {
      this.context.log(Resources.formatActivitiesNotRead(error));
      isRead = false;
    }
    finally {
      this.arriving = null;
    }
    this.current.set(arrived.reduce((shown, activity) => Pages.apply(shown, activity), next));
    return isRead;
  }

  public dismissRefusal(instance: string): void {
    if (!this.refused().has(instance))
      return;
    const next: Map<string, RefusedPage> = new Map<string, RefusedPage>(this.refused());
    next.delete(instance);
    this.refused.set(next);
  }

  private receiveAppName(name: string | null): void {
    this.name.set(name);
    for (const rename of this.renamers)
      rename();
  }

  private receiveActivity(payload: JsonValue): void {
    let activity: PageActivity;
    try {
      activity = PageAnswers.readActivity(payload);
    }
    catch (error) {
      if (!(error instanceof PageActivityEventMalformedException))
        throw error;
      this.context.log(Resources.formatActivityNotRead(error));
      return;
    }
    this.showActivity(activity);
  }

  private showActivity(activity: PageActivity): void {
    this.agentPages.noteAgent(activity.instance, activity.agentName);
    this.arriving?.push(activity);
    this.current.set(Pages.apply(this.current(), activity));
    const shown: ShownPage | undefined = activity.state === PageActivityState.Idle ? undefined
      : [...this.shown.values()].find(t => t.tab.id === activity.instance && this.typing.has(t.tab));
    if (!Object.isUndefined(shown))
      this.endTyping(shown.tab, shown.place, false);
    if (activity.action === PageAction.Navigating && activity.state === PageActivityState.Acting)
      for (const tab of this.shown.keys())
        if (tab.id === activity.instance)
          tab.controller.followNavigation();
    if (activity.refusal?.cause === PageRefusalCause.Name)
      this.showNameRefusal(activity.instance, activity.refusal);
    else if (!Object.isNull(activity.refusal) && !this.closed.has(activity.instance))
      this.refused.set(new Map<string, RefusedPage>(this.refused()).set(activity.instance, new RefusedPage(activity.agentName, activity.refusal.url, activity.refusal.origin)));
    if (activity.state === PageActivityState.Ended)
      this.closed.delete(activity.instance);
    const held: PaneTab | undefined = activity.state === PageActivityState.Ended && activity.isHandedOver ? [...this.shown.keys()].find(t => t.id === activity.instance) : undefined;
    if (!Object.isUndefined(held))
      this.context.openDocument(Resources.pageDocument, activity.instance, held.title, Pages.pageOptions);
  }

  // The site is allowed, so its tab says why it didn't open, as after an address the person typed, and offers no site to allow.
  private showNameRefusal(instance: string, refusal: PageRefusal): void {
    for (const tab of this.shown.keys())
      if (tab.id === instance)
        tab.controller.refuseNavigation(refusal.origin, refusal.url, RefusalCause.Name);
  }

  private noteShown(): void {
    this.shownInstances.set(new Set<string>([...this.shown.keys()].filter(t => Pages.showsView(t)).map(t => t.id)));
  }

  // A page with no view, whose controller starts Unavailable, or whose view is gone, opens no page beside it, as ARCHITECTURE.md's New tab says.
  private static showsView(tab: PaneTab): boolean {
    return tab.controller.status.state !== PaneState.Unavailable;
  }

  private static shows(tab: PaneTab, origin: string): boolean {
    return Pages.originOf(tab.controller.status.url) === origin;
  }

  private static originOf(url: string): string | undefined {
    return URL.parse(url)?.origin;
  }

  private static besideOf(commandArguments: JsonValue): string | null {
    return Object.isNull(commandArguments) ? Pages.focusedInstance() : Pages.instanceOf(commandArguments);
  }

  private static instanceOf(commandArguments: JsonValue): string | null {
    if (!PageAnswers.isObject(commandArguments))
      return null;
    // A tab's menu names the tab by its key alone.
    const key: JsonValue | undefined = commandArguments[Resources.tabArgument];
    if (Object.isString(key))
      return key.startsWith(Resources.pageTabPrefix) ? key.slice(Resources.pageTabPrefix.length) : null;
    const instance: JsonValue | undefined = commandArguments[Resources.instanceArgument];
    return commandArguments[Resources.documentArgument] === Resources.pageDocument && Object.isString(instance) ? instance : null;
  }

  // The tab to copy: the command list has the focus itself, so from there it's the page that shows, when only one does.
  private static copiedOf(commandArguments: JsonValue): string | null {
    const instance: string | null = Pages.besideOf(commandArguments);
    if (!Object.isNull(commandArguments) || !Object.isNull(instance))
      return instance;
    const [shown = null, ...others]: readonly (string | null)[] = [...document.querySelectorAll(Resources.pageSelector)]
      .filter(t => t.checkVisibility({ visibilityProperty: true })).map(t => t.getAttribute(Resources.pageInstanceAttribute));
    return others.length === 0 ? shown : null;
  }

  private static focusedInstance(): string | null {
    return [...document.querySelectorAll(Resources.pageSelector)].find(t => t.contains(document.activeElement))?.getAttribute(Resources.pageInstanceAttribute) ?? null;
  }

  private documentOptions(opener: OpenerPage | null, isBehind: boolean): IDocumentOptions {
    if (!Object.isNull(opener)) {
      const last: string | undefined = this.lastAsked.get(opener.instance);
      const after: string = !Object.isUndefined(last) && this.holds(last) ? last : opener.instance;
      const marker: IDocumentMarker = { glyph: Resources.openerGlyph, label: Resources.formatOpenedFrom(opener.title), tone: DocumentMarkerTone.Neutral };
      return isBehind ? { ...Pages.pageOptions, after, marker, activate: false } : { ...Pages.pageOptions, after, marker };
    }
    return isBehind ? { ...Pages.pageOptions, activate: false } : Pages.pageOptions;
  }

  private static apply(shown: ReadonlyMap<string, PageActivity>, activity: PageActivity): ReadonlyMap<string, PageActivity> {
    if (activity.state === PageActivityState.Ended && shown.get(activity.instance)?.activity !== activity.activity)
      return shown;
    const next: Map<string, PageActivity> = new Map<string, PageActivity>(shown);
    if (activity.state === PageActivityState.Ended)
      next.delete(activity.instance);
    else
      next.set(activity.instance, activity);
    return next;
  }

  // Whether one of an agent's calls runs on the page, rather than the agent only keeping control of it between calls.
  private isCalledOn(instance: string): boolean {
    const state: PageActivityState | undefined = this.current().get(instance)?.state;
    return !Object.isUndefined(state) && state !== PageActivityState.Idle;
  }

  private holds(instance: string): boolean {
    return this.pending.has(instance) || !Object.isUndefined(this.heldOpening(instance)) || [...this.shown.keys()].some(t => t.id === instance);
  }

  private shownPage(instance: string): ShownPage | undefined {
    return [...this.shown.values()].find(t => t.tab.id === instance);
  }

  private heldPlace(instance: string): PagePlace | undefined {
    return this.shownPage(instance)?.place ?? this.pending.get(instance) ?? this.heldOpening(instance)?.place;
  }

  private heldOpening(instance: string): OpeningPage | undefined {
    const opening: OpeningPage | undefined = this.opening.get(instance);
    return opening?.isTaken === false ? opening : undefined;
  }

  private yieldPage(instance: string): void {
    this.images.delete(instance);
    this.unshown.delete(instance);
    this.pending.delete(instance);
    this.behind.forget(instance);
    this.dropFirst(instance);
    this.agentPages.leaveTab(instance);
    this.opening.get(instance)?.take();
    for (const [tab, held] of this.shown) {
      if (tab.id !== instance)
        continue;
      this.shown.delete(tab);
      this.suggesters.delete(tab);
      this.noteShown();
      held.stop();
      this.stopFirstLoad(tab);
      tab.controller.close();
      this.markElsewhere(instance, true);
    }
  }

  private letGo(tab: PaneTab): void {
    const held: ShownPage | undefined = this.shown.get(tab);
    if (Object.isUndefined(held))
      return;
    this.shown.delete(tab);
    this.suggesters.delete(tab);
    this.noteShown();
    this.lastAsked.delete(tab.id);
    held.stop();
    this.stopFirstLoad(tab);
    const { url, title }: PaneStatus = tab.controller.status;
    this.noteUnshown(tab.id, new PagePlace(held.place.profileKey, url, held.place.image, title));
  }

  private noteUnshown(instance: string, place: PagePlace): void {
    if (String.isNullOrEmpty(place.url))
      this.unshown.delete(instance);
    else
      this.unshown.set(instance, place);
  }

  private forget(instance: string, isPersons: boolean = false): void {
    const title: string = [...this.shown.keys()].find(t => t.id === instance)?.controller.status.title
      ?? this.asleepPlace(instance)?.title ?? "";
    this.drop(instance);
    for (const showing of this.showing)
      if (showing.instance === instance)
        showing.close();
    this.request(BrowserMethods.forgetPage, new PageClosingRequest(instance, isPersons ? title : undefined).toJson(), Resources.formatNotKept);
    void this.startTabs.keepAsync();
  }

  // The other window opens the page from what the runtime part keeps of it, and of a tab that hasn't gone anywhere yet it keeps nothing before this.
  private async leaveAsync(instance: string): Promise<void> {
    const place: PagePlace = this.knownPlace(instance) ?? new PagePlace(Resources.linkProfile, "");
    await this.context.requestAsync(BrowserMethods.leavePage, Pages.recordOf(instance, place, place.url).toJson());
    this.left.add(instance);
  }

  // What this window knows of the tabs that moved away goes, as with a close, and the runtime part keeps the rest for the window that has them now.
  private dropMoved(): void {
    for (const instance of this.left)
      if (this.hasMoved(instance))
        this.drop(instance);
  }

  private hasMoved(instance: string): boolean {
    return Object.isNull(this.context.documentGroupOf(Resources.pageDocument, instance)());
  }

  private drop(instance: string): void {
    this.left.delete(instance);
    this.noteGone(instance);
    this.clearStartupTab(instance);
    this.markElsewhere(instance, false);
    this.pending.delete(instance);
    this.images.delete(instance);
    // A closed page is no longer held, so an app may open the same instance again before its view or its tab is gone.
    this.opening.delete(instance);
    for (const tab of [...this.shown.keys()])
      if (tab.id === instance)
        this.letGo(tab);
    this.unshown.delete(instance);
    this.dismissRefusal(instance);
    this.listed.delete(instance);
    this.focusing.delete(instance);
    this.blank.delete(instance);
    this.dropFirst(instance);
    this.replacements.delete(instance);
    this.fileTabs.delete(instance);
    if (this.current().has(instance))
      this.closed.add(instance);
    this.agentPages.closeTab(instance);
    this.blockings.forget(instance);
    this.sleeping.forget(instance);
    this.behind.forget(instance);
  }

  // What Browser itself knows of that keeps a tab awake. Noldova Desktop knows of the rest, such as a page that plays sound or holds typed text.
  private isInUse(tab: PaneTab): boolean {
    const { state }: PaneStatus = tab.controller.status;
    return !this.isOwn(tab) || state !== PaneState.Loaded || this.isAgents(tab.id) || tab.hasDraft()
      || tab.permissions.used().length > 0 || !Object.isNull(tab.permissions.question()) || !Object.isNull(tab.securityKeys.request())
      || this.downloads.rows().some(t => !t.isEnded && t.download.view === tab.view?.id);
  }

  // Whether an agent controls the tab, acted in it since the person last took it over, or may use it because it is shared.
  private isAgents(instance: string): boolean {
    return this.current().has(instance) || this.refused().has(instance) || this.sharing().has(instance) || !Object.isNull(this.targets.tabs().get(instance)?.recipient ?? null)
      || this.listings.isHeld(instance);
  }

  // What a sleeping tab opens again, or undefined for a tab that doesn't sleep.
  private asleepPlace(instance: string): PagePlace | undefined {
    return this.sleeping.instances().has(instance) ? this.pending.get(instance) : undefined;
  }

  // The open tabs that show no page now: those nobody looked at since the start, those opened behind and those asleep.
  private waitingPlaces(): ReadonlyMap<string, PagePlace> {
    const places: Map<string, PagePlace> = new Map<string, PagePlace>([...this.unshown, ...this.pending]);
    for (const tab of this.shown.keys())
      places.delete(tab.id);
    for (const instance of this.left)
      if (this.hasMoved(instance))
        places.delete(instance);
    return places;
  }

  private knownPlace(instance: string): PagePlace | undefined {
    return [...this.shown].find(([t]) => t.id === instance)?.[1].place ?? this.waitingPlaces().get(instance);
  }

  private tabsBeside(tab: PaneTab): readonly OpenTab[] {
    const waiting: readonly OpenTab[] = [...this.waitingPlaces()].map(([t, place]) => new OpenTab(t, place.url, place.title, place.image));
    return [...waiting, ...[...this.shown].filter(([t]) => t !== tab).map(([t, { place }]) => new OpenTab(t.id, t.controller.status.url, t.controller.status.title, place.image))];
  }

  // The tab waits as one that hasn't shown its page yet, with the address, the icon and the title it had. False when it closed meanwhile.
  private putAway(tab: PaneTab, url: string): boolean {
    const place: PagePlace | undefined = this.shown.get(tab)?.place;
    if (Object.isUndefined(place))
      return false;
    const asleep: PagePlace = new PagePlace(place.profileKey, url, place.image, place.title, true, tab.controller.ownZoom, place.isLed);
    this.release(tab);
    // The view ended before the tab let go of it, so the tab no longer says that it has a page.
    this.noteUnshown(tab.id, asleep);
    this.pending.set(tab.id, asleep);
    this.trackImage(tab.id, asleep);
    this.context.updateDocument(Resources.pageDocument, tab.id, { dimmed: Resources.asleep });
    return true;
  }

  private markElsewhere(instance: string, isElsewhere: boolean): void {
    if (this.heldElsewhere().has(instance) === isElsewhere)
      return;
    const next: Set<string> = new Set<string>(this.heldElsewhere());
    if (isElsewhere)
      next.add(instance);
    else
      next.delete(instance);
    this.heldElsewhere.set(next);
  }

  private followRedirect(tab: PaneTab, place: PagePlace, event: ViewRefusalEvent): boolean {
    const typing: TypedLoad | undefined = this.typing.get(tab);
    if (event.isAppPort || Object.isUndefined(typing) || this.entries.get(tab) !== typing.entry || this.isCalledOn(tab.id) || typing.hops >= Resources.redirectLimit) {
      this.endTyping(tab, place);
      return false;
    }
    typing.follow();
    void this.goOnAsync(tab, place, typing, event)
      .catch((error: unknown) => {
        this.context.log(Resources.formatRedirectNotFollowed(error));
        return null;
      })
      .then(navigation => this.endGoing(tab, place, typing, navigation));
    return true;
  }

  private async goOnAsync(tab: PaneTab, place: PagePlace, typing: TypedLoad, event: ViewRefusalEvent): Promise<WebViewNavigation | null> {
    // Stop, another navigation or a newer entry may have come while the answer was awaited, before a newer load of its own.
    const isLatest = (): boolean => this.shown.has(tab) && tab.controller.status.state !== PaneState.Unavailable && this.entries.get(tab) === typing.entry
      && this.typing.get(tab) === typing;
    let answer: TypedAddressAnswer;
    this.passing.add(tab);
    try {
      answer = PageAnswers.readTypedAddress(await this.context.requestAsync(BrowserMethods.passTypedRedirect, new TypedRedirectRequest(tab.id, place.profileKey, event.address).toJson()));
    } catch (error: unknown) {
      if (isLatest())
        this.refuseRedirect(tab, place, event);
      else
        this.leaveTyping(tab, place, typing);
      throw error;
    }
    if (!isLatest()) {
      this.leaveTyping(tab, place, typing);
      return null;
    }
    if (answer.kind === TypedAddressAnswerKind.Refused) {
      this.refuseRedirect(tab, place, event);
      return null;
    }
    typing.start(event.address, tab.controller.status);
    return this.navigateOwnAsync(tab, event.address, false, typing.keepsAsking, typing.address);
  }

  private navigateOwnAsync(tab: PaneTab, url: string, opensLocal: boolean, keepsAsking: boolean, enteredAddress: string | null): Promise<WebViewNavigation> {
    this.starting = tab;
    try {
      return NavigationStarts.goOn(tab.controller, () => tab.controller.navigateAsync(url, true, opensLocal, keepsAsking, enteredAddress));
    }
    finally {
      this.starting = null;
    }
  }

  private refuseRedirect(tab: PaneTab, place: PagePlace, event: ViewRefusalEvent): void {
    tab.controller.refuseNavigation(event.origin, event.address);
    this.endTyping(tab, place);
  }

  private endGoing(tab: PaneTab, place: PagePlace, typing: TypedLoad, navigation: WebViewNavigation | null): void {
    typing.answer(navigation?.kind === WebViewNavigationKind.Started);
    if (this.typing.get(tab) === typing && typing.isOver(tab.controller.status))
      this.endTyping(tab, place);
  }

  private leaveTyping(tab: PaneTab, place: PagePlace, typing: TypedLoad): void {
    if (this.typing.get(tab) === typing)
      this.endTyping(tab, place, false);
  }

  private endTyping(tab: PaneTab, place: PagePlace, mayJoin: boolean = true): void {
    this.typing.delete(tab);
    tab.controller.leaveRedirect();
    if (!this.passing.delete(tab))
      return;
    const status: PaneStatus = tab.controller.status;
    const isLanded: boolean = mayJoin && status.state === PaneState.Loaded && !this.isCalledOn(tab.id);
    const log = (error: unknown): void => this.context.log(Resources.formatRedirectsNotEnded(error));
    const landing: Promise<unknown> = isLanded ? this.context.requestAsync(BrowserMethods.allowTypedAddress, new TypedAddressRequest(place.profileKey, status.url).toJson()) : Promise.resolve();
    landing.catch(log).then(() => this.context.requestAsync(BrowserMethods.endTypedRedirects, new PageRequest(tab.id).toJson())).catch(log);
  }

  private async openViewAsync(instance: string, place: PagePlace | null, showing: PageShowing): Promise<PaneTab | null> {
    if (Object.isNull(place) || this.isClosed)
      return null;
    const opening: OpeningPage = new OpeningPage(place);
    this.opening.set(instance, opening);
    this.trackImage(instance, place);
    const copy: PageCopy | undefined = this.copies.get(instance);
    // The first page shows at its site's zoom from its first frame, so the zooms come before it.
    const preparing: Promise<unknown> = Promise.all([this.listings.prepareAsync(), this.siteZooms.prepareAsync(place.profileKey)]);
    const isKept: boolean = place.profileKey === Resources.linkProfile;
    const isSettled: boolean = !isKept || !place.isRestored || await this.isSettledAsync();
    // No view opens only to close again, which would take what is kept of the tab with it.
    if (this.isClosed)
      return null;
    const options: IWebViewOpenOptions = { ...this.viewOptions(place.profileKey, copy?.view ?? null), ...isKept ? { sessionKey: Resources.pageSessionKey, startsFresh: !isSettled } : {} };
    const view: IWebViewHandle | null = await this.openHandleAsync(instance, place, options, copy).catch((error: unknown) => {
      this.context.log(Resources.formatViewNotOpened(error));
      return null;
    });
    await preparing;
    const isTaken: boolean = opening.isTaken;
    if (this.opening.get(instance) === opening)
      this.opening.delete(instance);
    const tab: PaneTab = new PaneTab(instance, view, () => this.listings.keepsToList(instance, place.profileKey), () => this.listings.resume(instance),
      () => this.listings.keepsAsking(instance, place.profileKey), t => this.isOwnLocal(place.profileKey, t));
    if (this.isClosed || isTaken || showing.isClosedMeanwhile) {
      tab.controller.close();
      if (isTaken && !showing.isClosedMeanwhile)
        this.markElsewhere(instance, true);
      return null;
    }
    if (isKept && place.isRestored && isSettled)
      tab.controller.bringBack(place.url);
    this.shown.set(tab, new ShownPage(tab, place, this.follow(tab, place)));
    this.sleeping.noteOpened(instance);
    tab.controller.onSiteZoom((host, zoom) => this.siteZooms.remember(instance, place.profileKey, host, zoom));
    this.applyZoom(tab, place);
    if (!Object.isNull(place.zoom))
      tab.controller.restoreZoomAsync(place.zoom).catch((error: unknown) => this.context.log(Resources.formatZoomNotApplied(error)));
    // Settings may have changed while the view opened.
    if (!Object.isUndefined(options.downloads) && options.downloads !== this.downloadChoice)
      this.chooseDownloads(tab);
    if (place.profileKey === Resources.linkProfile)
      void this.targets.refreshAsync();
    this.noteShown();
    const refusal: AddressRefusal | null | undefined = this.external.get(instance);
    if (!Object.isUndefined(refusal) && !Object.isNull(refusal)) {
      this.external.delete(instance);
      tab.controller.refuseAddress(refusal);
    }
    else if (!String.isNullOrEmpty(place.url) && !Object.isNull(view)) {
      if (place.isRestored)
        this.comeBack(instance, place);
      this.goFirst(tab, place);
    }
    return tab;
  }

  // An address on this computer or its network comes back as what it was: the person's choice, or that of a page that led the tab there.
  private comeBack(instance: string, place: PagePlace): void {
    if (this.isOwnLocal(place.profileKey, place.url))
      this.noteChoice(instance, place.isLed);
  }

  private noteChoice(instance: string, isLed: boolean): void {
    if (isLed)
      this.leads.set(instance, new PageLead(null));
    else
      this.chosen.add(instance);
  }

  // Whether nothing the person removed is left in what is kept of their own tabs. A tab that comes back waits for the answer. While that can't be said, it comes back with
  // its address alone, and what was kept of it goes: it would otherwise come back at a later start, when the tab has long moved on.
  private async isSettledAsync(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late: Promise<boolean> = new Promise<boolean>(resolve => {
      timer = setTimeout(() => {
        this.context.log(Resources.removalsNotSettledInTime);
        resolve(false);
      }, Resources.readyPageLimitMilliseconds);
    });
    try {
      return await Promise.race([this.context.requestAsync(BrowserMethods.settleRemovals, null).then(t => t === true), late]);
    }
    catch (error) {
      this.context.log(Resources.formatRemovalsNotSettled(error));
      return false;
    }
    finally {
      clearTimeout(timer);
    }
  }

  // An agent may have begun to act in the first tab since the copy was asked for, so once the copy is made the runtime part hears of it again.
  private async openHandleAsync(instance: string, place: PagePlace, options: IWebViewOpenOptions, copy: PageCopy | undefined): Promise<IWebViewHandle> {
    const pane: WebViewPane = new WebViewPane(QualifiedName.parse(Resources.pageDocument), instance);
    const view: IWebViewHandle = await this.context.webViews.openAsync(pane, place.profileKey, options);
    if (Object.isUndefined(copy) || Object.isNull(copy.view))
      return view;
    try {
      await this.noteOpeningAsync(instance, copy.source);
      return view;
    }
    catch (error) {
      view.close();
      throw error;
    }
  }

  // Only the person's own tabs download files, and the runtime part may still refuse, as while an agent acts there.
  private viewOptions(profileKey: string, historyOf: string | null): IWebViewOpenOptions {
    const name: string = Resources.formatBrowserStart(this.browserName());
    const history: IWebViewOpenOptions = { name, keepsFormText: true, developerTools: true, ...Object.isNull(historyOf) ? {} : { historyOf } };
    return profileKey === Resources.linkProfile ? { ...history, downloads: this.downloadChoice, downloadsWait: true, downloadsNeedPermit: true } : history;
  }

  private get downloadChoice(): WebViewDownloads {
    return this.context.readSetting(Resources.askWhereToSaveSetting) === true ? WebViewDownloads.Ask : WebViewDownloads.ToDownloads;
  }

  private applyZooms(): void {
    for (const { tab, place } of this.shown.values())
      this.applyZoom(tab, place);
  }

  // A tab an agent has follows no site's zoom, and its own changes nothing for the person's tabs.
  private applyZoom(tab: PaneTab, place: PagePlace): void {
    const usual: number = Number(this.context.readSetting(Resources.pageZoomSetting)) / 100;
    const hosts: ReadonlyMap<string, number> | null = this.listings.isAgents(tab.id, place.profileKey) ? null : this.siteZooms.hostsOf(place.profileKey);
    tab.controller.useZoomsAsync(new WebViewZooms(usual, hosts)).catch((error: unknown) => this.context.log(Resources.formatZoomNotApplied(error)));
  }

  private applyDownloadChoice(): void {
    for (const { tab, place } of this.shown.values())
      if (place.profileKey === Resources.linkProfile && Pages.showsView(tab))
        this.chooseDownloads(tab);
  }

  private chooseDownloads(tab: PaneTab): void {
    tab.view?.setDownloadsAsync(this.downloadChoice).catch((error: unknown) => this.context.log(Resources.formatDownloadChoiceNotApplied(error)));
  }

  // The page a download came from: the one its tab shows, or for a tab that opened for the file alone, the one its link was on.
  private pageOf(view: string): string | null {
    const tab: PaneTab | undefined = this.tabOf(view);
    if (Object.isUndefined(tab))
      return null;
    const url: string = tab.controller.status.url;
    const opener: string = this.fileTabs.get(tab.id) ?? "";
    return !String.isNullOrEmpty(opener) ? opener : String.isNullOrEmpty(url) ? null : url;
  }

  private tabOf(view: string): PaneTab | undefined {
    return [...this.shown.keys()].find(t => t.view?.id === view);
  }

  // A tab whose link was a file has nothing to show once the file is on its way. One that waits for the person, or whose save dialog may still
  // be open, stays until then, since closing it cancels the one and takes the page from behind the other.
  private closeFileTabs(): void {
    for (const { download, isEnded, isMoving } of this.downloads.rows()) {
      const tab: PaneTab | undefined = this.tabOf(download.view);
      const isPlaced: boolean = isEnded || (isMoving && (!Object.isNull(download.path) || this.downloadChoice === WebViewDownloads.ToDownloads));
      if (Object.isUndefined(tab) || !isPlaced || !this.fileTabs.has(tab.id) || tab.controller.status.state === PaneState.Loading || !String.isNullOrEmpty(tab.controller.status.url))
        continue;
      this.context.closeDocument(Resources.pageDocument, tab.id);
      this.forget(tab.id);
    }
  }

  // Loads the page again for a setting that changes now, once it is saved. A site or an address that came meanwhile isn't the one the setting was
  // changed on. Another page of the same site may have loaded without the setting, so it loads again too, but a page the person asked for since the
  // change gets it at its next load, so nothing takes that one's place. Another setting's reload is no such page: it may have come before this setting
  // was saved.
  private followSetting(tab: PaneTab): () => Promise<void> {
    const { url }: PaneStatus = tab.controller.status;
    const origin: string | undefined = Pages.originOf(url);
    const isUnasked: () => boolean = NavigationStarts.watchRequests(tab.controller);
    const isOnSite: () => boolean = () => Pages.originOf(tab.controller.status.url) === origin;
    return async () => {
      if (isUnasked() && isOnSite())
        await NavigationStarts.startBy(tab.controller, t => t && isOnSite(), () => tab.controller.reloadAsync());
    };
  }

  private goFirst(tab: PaneTab, place: PagePlace): void {
    const { url }: PagePlace = place;
    tab.startAddress.set(url);
    this.startReadyAsync(tab, () => this.loadFirstAsync(tab, place, url))
      .catch((error: unknown) => {
        tab.startAddress.set(null);
        this.context.log(Resources.formatNotOpened(error));
      });
  }

  // Starts the view's first load once the runtime part has given the view its workspace's origins, or didn't in time, unless something else took the
  // load's place meanwhile.
  private startReadyAsync(tab: PaneTab, start: () => Promise<void>): Promise<void> {
    this.firstLoads.get(tab)?.();
    const over: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const timer: ReturnType<typeof setTimeout> = setTimeout(() => {
      this.context.log(Resources.notReadyInTime);
      over.resolve();
    }, Resources.readyPageLimitMilliseconds);
    const cancel = (): void => {
      clearTimeout(timer);
      over.resolve();
    };
    const isWaiting = (): boolean => this.firstLoads.get(tab) === cancel;
    this.firstLoads.set(tab, cancel);
    const ready: Promise<void> = this.context.requestAsync(BrowserMethods.readyPage, new PageRequest(tab.id).toJson())
      .then(() => undefined, (error: unknown) => {
        if (isWaiting())
          this.context.log(Resources.formatNotReady(error));
      });
    return Promise.race([ready, over.promise])
      .then(() => {
        if (!isWaiting())
          return undefined;
        cancel();
        this.firstLoads.delete(tab);
        return start();
      });
  }

  // The answer to a refused navigation says only when the site's name was the reason, but a page that keeps to the workspace's sites because of
  // an agent, such as one opened from its tab or restored after a restart, was otherwise most likely refused for them, so its state says what helps.
  private async loadFirstAsync(tab: PaneTab, place: PagePlace, url: string): Promise<void> {
    const isListed: boolean = this.listed.delete(tab.id) || this.listings.isListed(tab.id);
    // The answer comes as the load starts, so the start address stays until the page has one of its own, or the load ends without one, as a
    // stopped one or a file's does. The view's own start at about:blank leaves the pane empty.
    let isLoading: boolean = false;
    const unsubscribe: () => void = tab.controller.onChange(t => {
      isLoading ||= t.state === PaneState.Loading;
      if (String.isNullOrEmpty(t.url) && (t.state === PaneState.Loading || (t.state === PaneState.Empty && !isLoading)))
        return;
      unsubscribe();
      tab.startAddress.set(null);
    });
    const isWanted: () => boolean = NavigationStarts.watchRequests(tab.controller);
    const answer: WebViewNavigation = await NavigationStarts.goOn(tab.controller, () => this.startFirstAsync(tab, place, url));
    if (isListed && isWanted() && answer.kind === WebViewNavigationKind.Refused && !Object.isNull(answer.origin))
      tab.controller.refuseNavigation(answer.origin, url, Resources.refusalCauseOf(url, !answer.isUnreachable));
  }

  private startFirstAsync(tab: PaneTab, place: PagePlace, shown: string): Promise<WebViewNavigation> {
    const url: string = this.logins.get(tab.id) ?? shown;
    this.logins.delete(tab.id);
    this.startingFirst = tab;
    try {
      if (this.external.delete(tab.id) || place.isRestored && place.profileKey === Resources.linkProfile && URL.parse(url)?.protocol === Resources.fileProtocol)
        return tab.controller.navigateAsync(url, false, true, true);
      const copy: PageCopy | undefined = this.copies.get(tab.id);
      if (this.copies.delete(tab.id) && !Object.isUndefined(copy))
        return tab.controller.openCopyAsync(url, this.chosen.delete(tab.id), copy.keepsAsking || this.listings.keepsAsking(tab.id, place.profileKey),
          place.isLed ? new PageLead(null) : null);
      return tab.controller.navigateAsync(url, this.asked.delete(tab.id), this.chosen.delete(tab.id),
        this.listings.keepsAsking(tab.id, place.profileKey), null, this.leads.get(tab.id) ?? null);
    }
    finally {
      this.leads.delete(tab.id);
      this.startingFirst = null;
    }
  }

  // What is kept for the tab's first load belongs to its address alone, so none of it is left for a later one, such as the load of a tab that slept.
  private dropFirst(instance: string): void {
    this.asked.delete(instance);
    this.leads.delete(instance);
    this.chosen.delete(instance);
    this.logins.delete(instance);
    this.copies.delete(instance);
    this.external.delete(instance);
  }

  private stopFirstLoad(tab: PaneTab): void {
    this.firstLoads.get(tab)?.();
    this.firstLoads.delete(tab);
    tab.startAddress.set(null);
  }

  private trackImage(instance: string, place: PagePlace): void {
    if (Object.isNull(place.image))
      this.images.delete(instance);
    else
      this.images.set(instance, place);
  }

  private async restoreImageAsync(instance: string): Promise<void> {
    const showing: PageShowing = new PageShowing(instance);
    this.showing.add(showing);
    try {
      const record: PageRecord | null = await this.readAsync(instance);
      if (record?.instance !== instance || showing.isClosedMeanwhile || this.isClosed || this.holds(instance))
        return;
      const isCleared: boolean = showing.clearedProfiles.has(record.profileKey);
      const place: PagePlace = new PagePlace(record.profileKey, record.url, isCleared ? null : record.image, record.title);
      this.noteUnshown(instance, place);
      for (const suggester of this.suggesters.values())
        suggester.findAgain();
      if (isCleared)
        return;
      if (!Object.isUndefined(record.image)) {
        this.trackImage(instance, place);
        this.context.updateDocument(Resources.pageDocument, instance, { image: record.image });
      }
      // The layout kept the name the tab showed last, which is the refused address's when the app closed on a refusal; the tab holds the page before.
      if (!Object.isUndefined(record.title))
        this.context.updateDocument(Resources.pageDocument, instance, { title: record.title });
    }
    catch (error) {
      this.context.log(Resources.formatImageNotRead(error));
    }
    finally {
      this.showing.delete(showing);
    }
  }

  private async readAsync(instance: string): Promise<PageRecord | null> {
    return PageAnswers.readRecord(await this.context.requestAsync(BrowserMethods.readPage, new PageRequest(instance).toJson()));
  }

  private static statusOf(state: PaneStatus, browserName: string | null, isBrowserApp: boolean): IDocumentStatus | null {
    switch (state.state) {
      case PaneState.Failed:
        return { glyph: Resources.pageErrorGlyph, description: Resources.formatPageStateText(state, browserName).heading, tone: DocumentTone.Failed };
      case PaneState.Refused:
        return { glyph: Resources.pageBlockedGlyph, description: Resources.formatPageStateText(state, browserName, null, isBrowserApp).heading, tone: DocumentTone.Neutral };
      default:
        return null;
    }
  }

  private static placeNow({ tab, place }: ShownPage): PagePlace {
    const { url, title }: PaneStatus = tab.controller.status;
    return new PagePlace(place.profileKey, url, place.image, title, false, null, tab.controller.isLed);
  }

  private static placeOf(record: PageRecord | null, showing: PageShowing): PagePlace | null {
    return Object.isNull(record) ? null : new PagePlace(record.profileKey, record.url, showing.clearedProfiles.has(record.profileKey) ? null : record.image, record.title, true, null, record.isLed === true);
  }

  private static recordOf(instance: string, { profileKey, image, title, isLed }: PagePlace, url: string): PageRecord {
    return new PageRecord(instance, profileKey, url, image ?? undefined, title, isLed);
  }

  private remember(instance: string, place: PagePlace, url: string): void {
    this.request(BrowserMethods.rememberPage, Pages.recordOf(instance, place, url).toJson(), Resources.formatNotKept);
  }

  private follow(tab: PaneTab, place: PagePlace): () => void {
    let title: string = "";
    let refused: string | null = null;
    let url: string = place.url;
    let clearWorking: (() => void) | null = null;
    let shownStatus: IDocumentStatus | null = null;
    place.image = tab.controller.favicon ?? place.image;
    const remember = (): void => this.remember(tab.id, place, url);
    const showImage = (): void => {
      this.trackImage(tab.id, place);
      this.context.updateDocument(Resources.pageDocument, tab.id, { image: place.image });
    };
    remember();
    const showStatus = (status: PaneStatus): void => {
      const next: IDocumentStatus | null = Pages.statusOf(status, this.browserName(), this.context.isBrowserApp);
      if (next?.description !== shownStatus?.description) {
        shownStatus = next;
        this.context.updateDocument(Resources.pageDocument, tab.id, { status: next });
      }
    };
    const rename = (): void => showStatus(tab.controller.status);
    this.renamers.add(rename);
    let was: PaneStatus = tab.controller.status;
    const stopStatus: () => void = tab.controller.onChange(status => {
      const notice = this.replacements.get(tab.id);
      if (!Object.isUndefined(notice) && status.state !== PaneState.Loading && status.state !== PaneState.Empty) {
        this.replacements.delete(tab.id);
        if (status.state === PaneState.Loaded && status.url === notice.address && this.shown.has(notice.tab)
          && notice.tab.controller.status === notice.status && !notice.tab.hasDraft() && !this.isHeldByAgent(notice.tab))
          this.closeLast(notice.tab.id);
      }
      // A load that starts leaves no entry: it may be one asked for before it, such as the address entered just before, which starts only now.
      if (status.state === PaneState.Loading && was.state !== PaneState.Loading)
        this.findUnopened(tab)?.noteLoad();
      if ((status.state === PaneState.Unavailable) !== (was.state === PaneState.Unavailable))
        this.noteShown();
      was = status;
      if (status.state !== PaneState.Loading && this.fileTabs.has(tab.id)) {
        if (String.isNullOrEmpty(status.url))
          this.closeFileTabs();
        else
          this.fileTabs.delete(tab.id);
      }
      if (this.typing.get(tab)?.isOver(status) === true)
        this.endTyping(tab, place);
      if (status.state === PaneState.Loading)
        this.dismissRefusal(tab.id);
      const isWorking: boolean = status.state === PaneState.Loading || tab.controller.isGoingOn;
      if (isWorking && Object.isNull(clearWorking))
        clearWorking = this.context.markWorking(Resources.pageDocument, tab.id);
      else if (!isWorking && !Object.isNull(clearWorking)) {
        clearWorking();
        clearWorking = null;
      }
      const settled: string | null = tab.settledTitle;
      refused = status.refusedName ?? refused;
      // A download, for one, ends a load without a page, and then the refusal before it no longer names the tab.
      const isRefusalOver: boolean = title === refused && status.state !== PaneState.Loading;
      const shown: string | null = status.refusedName ?? settled ?? (isRefusalOver ? tab.title : null);
      if (!Object.isNull(shown) && shown !== title) {
        title = shown;
        this.context.updateDocument(Resources.pageDocument, tab.id, { title });
      }
      const isMoved: boolean = status.url !== url && !String.isNullOrEmpty(status.url);
      // A page that couldn't load has no title of its own, so the kept one stays, as the icon does. That of the page before isn't the new address's.
      const named: string | null = Object.isNull(settled) || status.state === PaneState.Failed ? null : status.title;
      const kept: string = named ?? (isMoved ? "" : place.title);
      const isRenamed: boolean = place.profileKey === Resources.linkProfile && place.title !== kept;
      if (isRenamed)
        place.title = kept;
      const isLed: boolean = String.isNullOrEmpty(status.url) ? place.isLed : tab.controller.isLed;
      const isLeadChanged: boolean = place.isLed !== isLed;
      place.isLed = isLed;
      showStatus(status);
      if (isMoved) {
        if (!Object.isNull(place.image) && URL.parse(status.url)?.origin !== URL.parse(url)?.origin) {
          place.image = null;
          showImage();
        }
        url = status.url;
        remember();
      }
      else if (isRenamed || isLeadChanged)
        remember();
    });
    const stopWindows: () => void = tab.controller.onNewWindow((event: ViewNewWindowEvent) => {
      if (event.isFromLink)
        this.openLinkTab(tab, place, event.address, event.isBackgroundTab, new PageLead(event.origin));
      // A page nobody has looked at opens no window by itself, also on a site that may.
      else if (event.isFromPress || (!this.behind.isUnseen(tab.id) && this.popupSites.allows(tab.controller.status.url)))
        this.openWindow(tab, place, event.address, new PageLead(event.origin, event.form), event.isBackgroundTab);
      else
        tab.controller.offerPopup(event.address, event.origin, event.form);
    });
    const stopRedirects: () => void = tab.controller.onRefusedRedirect(event => this.followRedirect(tab, place, event));
    const stopDevices: () => void = tab.permissions.onUsedChanged(() => this.showMarker(tab));
    const stopLinks: () => void = tab.controller.onLinkPress(() => {
      if (this.findUnopened(tab)?.noteLoad() === false)
        this.leaveEntry(tab);
      const typing: TypedLoad | undefined = this.typing.get(tab);
      if (typing?.asksToGoOn === true)
        this.leaveTyping(tab, place, typing);
    });
    const stopPresses: () => void = tab.controller.onRefusedPress(event => this.followPress(tab, event));
    showImage();
    const stopImage: () => void = tab.controller.onFavicon(next => {
      if (next === place.image || (Object.isNull(next) && tab.controller.status.state === PaneState.Failed))
        return;
      place.image = next;
      showImage();
      remember();
    });
    // Another navigation takes the place of a first load that still waits for the view, which would otherwise send the tab back, or for its site.
    // The first load itself was asked for before any address the person entered, so it takes no entry's place.
    const stopStarts: () => void = NavigationStarts.listen(tab.controller, () => {
      if (this.startingFirst === tab)
        return;
      this.stopFirstLoad(tab);
      this.dropFirst(tab.id);
      if (this.starting !== tab)
        this.leaveEntry(tab);
    });
    return () => {
      this.renamers.delete(rename);
      stopStatus();
      stopWindows();
      stopRedirects();
      stopLinks();
      stopPresses();
      stopDevices();
      stopImage();
      stopStarts();
      clearWorking?.();
    };
  }

  // The page that is shown, for an address the person opens from its menu.
  private static leadOf(tab: PaneTab): PageLead {
    return new PageLead(URL.parse(tab.controller.status.url)?.origin ?? null);
  }

  // Noldova Desktop hears which page chose the address, so one on this computer or its network opens as other browsers open it for a page.
  private openWindow(tab: PaneTab, place: PagePlace, url: string, lead: PageLead, isBehind: boolean = false, isAsked: boolean = false,
    opener: OpenerPage = new OpenerPage(tab)): void {
    const refuse = (error: unknown): void => {
      this.context.log(Resources.formatNewWindowNotOpened(error));
      tab.controller.refuseRequest(RefusedRequest.NewWindow, url);
    };
    if (place.profileKey === Resources.linkProfile) {
      this.openFromAsync(opener, place, url, lead, isBehind, isAsked).catch(refuse);
      return;
    }
    try {
      this.openAt(new PagePlace(place.profileKey, url), null, opener, isBehind);
    }
    catch (error) {
      refuse(error);
    }
  }

  private async noteOpeningAsync(instance: string, opener: string, isByPage: boolean = false): Promise<void> {
    if (await this.context.requestAsync(BrowserMethods.openFromPage, new PageOpeningRequest(instance, opener, isByPage).toJson()) === true)
      this.listed.add(instance);
  }

  // The runtime part hears which of the person's tabs a new one comes from before it opens, since a tab an agent acts on opens only tabs that
  // keep to the workspace's sites too. When it doesn't take that, nothing opens.
  private async openFromAsync(opener: OpenerPage, place: PagePlace, url: string, lead: PageLead, isBehind: boolean, isAsked: boolean): Promise<void> {
    const instance: string = crypto.randomUUID();
    await this.noteOpeningAsync(instance, opener.instance, !isAsked);
    if (isAsked) {
      this.asked.add(instance);
      this.fileTabs.set(instance, opener.url);
    }
    this.leads.set(instance, lead);
    this.openAt(new PagePlace(place.profileKey, url, null, "", false, null, this.isOwnLocal(place.profileKey, url)), instance, opener, isBehind);
  }

  // The person's own press on a link chose its address, so its site joins the workspace as a typed address's does, in the order
  // of the presses, and the press is their own next step in the tab.
  private openLinkTab(tab: PaneTab, place: PagePlace, url: string, isBehind: boolean, lead: PageLead): void {
    const opener: OpenerPage = new OpenerPage(tab);
    this.linkTabs = this.linkTabs
      .then(() => this.context.requestAsync(BrowserMethods.allowTypedAddress, new TypedAddressRequest(place.profileKey, url, null, true).toJson()))
      .then(() => undefined, (error: unknown) => this.context.log(Resources.formatLinkNotAllowed(error)))
      .then(() => this.listings.resume(tab.id))
      .then(() => this.openWindow(tab, place, url, lead, isBehind, true, opener));
  }

  // The person's own click on a link goes there as their typed address does, whatever the workspace's sites. A port the app itself uses never opens.
  private followPress(tab: PaneTab, event: ViewRefusalEvent): boolean {
    if (event.isAppPort) {
      tab.controller.refuseAddress(AddressRefusal.AppPort, event.origin);
      return true;
    }
    this.goToAsync(tab, event.address, true).catch((error: unknown) => this.context.log(Resources.formatPressNotFollowed(error)));
    return true;
  }

  private receiveShares(payload: JsonValue): void {
    try {
      this.showShares(PageAnswers.readShares(payload));
    }
    catch (error) {
      if (!(error instanceof PageSharesMalformedException))
        throw error;
      this.context.log(Resources.formatShareNotRead(error));
    }
  }

  // Each tab here whose share started, ended or passed to another agent shows it with its marker.
  private showShares(shares: readonly PageShare[]): void {
    if (this.isClosed)
      return;
    const before: ReadonlyMap<string, PageShare> = this.sharing();
    const after: ReadonlyMap<string, PageShare> = new Map<string, PageShare>(shares.map(t => [t.instance, t]));
    this.sharing.set(after);
    this.updateMarkers(before, this.targets.tabs());
  }

  private updateMarkers(before: ReadonlyMap<string, PageShare>, targets: ReadonlyMap<string, TargetTab>): void {
    for (const tab of this.shown.keys()) {
      const was = targets.get(tab.id)?.recipient?.agentName ?? before.get(tab.id)?.agentName;
      const now = this.targets.tabs().get(tab.id)?.recipient?.agentName ?? this.sharing().get(tab.id)?.agentName;
      if (was !== now)
        this.showMarker(tab);
    }
  }

  // A device the person let the page use matters more than who shares the tab, which the bar over the page says too.
  private showMarker(tab: PaneTab): void {
    const devices: readonly WebViewPermission[] = tab.permissions.used();
    const agentName: string | undefined = this.targets.tabs().get(tab.id)?.recipient?.agentName ?? this.sharing().get(tab.id)?.agentName;
    const marker: IDocumentMarker | null = devices.length > 0 ? { glyph: Resources.glyphOfPermissions(devices), label: Resources.formatDevicesMarker(devices) }
      : Object.isUndefined(agentName) ? null : { glyph: Resources.sharedGlyph, label: Resources.formatSharedMarker(agentName) };
    this.context.updateDocument(Resources.pageDocument, tab.id, { marker });
  }

  private request(method: string, parameters: JsonValue, formatFailure: (error: unknown) => string): void {
    this.context.requestAsync(method, parameters).catch((error: unknown) => this.context.log(formatFailure(error)));
  }
}
