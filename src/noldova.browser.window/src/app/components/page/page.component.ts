/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, DestroyRef, type EffectRef, ElementRef, EnvironmentInjector, ErrorHandler, Injector, type OnInit, type Signal, type WritableSignal, afterNextRender, afterRenderEffect,
  computed, effect, inject, input, linkedSignal, signal, untracked, viewChild
} from "@angular/core";
import { type Bookmark, PageAction, type PageActivity, PageActivityState, type PageBlocking, type PageShare } from "@noldova/browser.protocol";
import { WebViewAction } from "@noldova/desktop.protocol";
import { type IWebViewHandle, type IWindowPartContext, LinkPlace, WindowPartTokens } from "@noldova/desktop.window";
import { Announcer, DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { EntryAnswer } from "../../enums/entry-answer.ts";
import { PaneState } from "../../enums/pane-state.ts";
import { EnteredLoad } from "../../models/entered-load.ts";
import { KeptGroupEntry } from "../../models/kept-group-entry.ts";
import { NewPageEntry } from "../../models/new-page-entry.ts";
import type { OpenedPage } from "../../models/opened-page.ts";
import type { PaneTab } from "../../models/pane-tab.ts";
import type { RefusedPage } from "../../models/refused-page.ts";
import type { SiteDetail } from "../../models/site-detail.ts";
import { TargetRecipient } from "../../models/target-recipient.ts";
import type { Bookmarks } from "../../services/bookmarks.ts";
import type { DataClearing } from "../../services/data-clearing.ts";
import type { EntrySuggester } from "../../services/entry-suggester.ts";
import type { Downloads } from "../../services/downloads.ts";
import { MarkLayer } from "../../services/mark-layer.ts";
import { PageKeys } from "../../services/page-keys.ts";
import { Pages } from "../../services/pages.ts";
import { PlaceholderTracker } from "../../services/placeholder-tracker.ts";
import { AgentBarComponent } from "../agent-bar/agent-bar.component.ts";
import { AppLinkQuestionComponent } from "../app-link-question/app-link-question.component.ts";
import { BrowsingDataDialogComponent } from "../browsing-data-dialog/browsing-data-dialog.component.ts";
import { FindBarComponent } from "../find-bar/find-bar.component.ts";
import { LinkLabelComponent } from "../link-label/link-label.component.ts";
import { NewPageComponent } from "../new-page/new-page.component.ts";
import { PageStateComponent } from "../page-state/page-state.component.ts";
import { PaneToolbarComponent } from "../pane-toolbar/pane-toolbar.component.ts";
import { PermissionQuestionComponent } from "../permission-question/permission-question.component.ts";
import { RequestNoticeComponent } from "../request-notice/request-notice.component.ts";
import { SecurityKeyNoticeComponent } from "../security-key-notice/security-key-notice.component.ts";
import { ZoomPanelComponent } from "../zoom-panel/zoom-panel.component.ts";

@Component({
  selector: "nol-browser-page",
  imports: [AgentBarComponent, AppLinkQuestionComponent, FindBarComponent, LinkLabelComponent, NewPageComponent, PageStateComponent, PaneToolbarComponent, PermissionQuestionComponent,
    RequestNoticeComponent, SecurityKeyNoticeComponent, ZoomPanelComponent],
  templateUrl: "./page.component.html",
  styleUrl: "./page.component.css",
  host: {
    "class": "nol-browser-page",
    "[attr.data-instance]": "instance()",
    "(keydown)": "pressKey($event)",
    "(window:blur)": "endFormQuestion()"
  }
})
export class PageComponent implements OnInit {
  private static count: number = 0;
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly injector: Injector = inject(Injector);
  private readonly environment: EnvironmentInjector = inject(EnvironmentInjector);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly pages: Pages = Pages.of(this.context);
  private readonly version: WritableSignal<number> = signal(0);
  private readonly view: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("view");
  private readonly toolbar: Signal<PaneToolbarComponent | undefined> = viewChild(PaneToolbarComponent);
  private readonly findBar: Signal<FindBarComponent | undefined> = viewChild(FindBarComponent);
  private readonly pageState: Signal<PageStateComponent | undefined> = viewChild(PageStateComponent);
  private tracker: PlaceholderTracker | null = null;
  private trackedView: IWebViewHandle | null = null;
  private markLayer: MarkLayer | null = null;
  private isDestroyed: boolean = false;
  // Whether the person pressed a key or the pointer since the tab opened. A menu that gives the focus back as it closes is none of that.
  private hasInput: boolean = false;
  private entered: EnteredLoad | null = null;
  private readonly isMarked: Signal<boolean> = computed(() => !Object.isNull(this.mark()));
  private readonly zoom: WritableSignal<number> = signal(1);
  private readonly showsNewPage: WritableSignal<boolean> = signal(this.readNewPage());

  protected readonly pageId: string = `${Resources.pageId}${PageComponent.count++}`;
  protected readonly pageAnchor: string = `${Resources.pageAnchorPrefix}${this.pageId}`;
  protected readonly downloads: Downloads = this.pages.downloads;
  protected readonly bookmarks: Bookmarks = this.pages.bookmarks;
  protected readonly platform: string = PageKeys.platformOf(navigator.platform);
  protected readonly appName: Signal<string | null> = this.pages.appName;
  protected readonly browserName: Signal<string | null> = this.pages.browserName;
  protected readonly isBrowserApp: boolean = this.context.isBrowserApp;
  protected readonly noticeId: string = `${this.pageId}${Resources.noticeId}`;
  protected readonly stateHeadingId: string = `${this.pageId}${Resources.stateHeadingId}`;
  protected readonly tab: WritableSignal<PaneTab | null> = signal(null);
  protected readonly isForgotten: WritableSignal<boolean> = signal(false);
  protected readonly isFinding: WritableSignal<boolean> = signal(false);
  protected readonly isElsewhere: Signal<boolean> = computed(() => this.pages.elsewhere().has(this.instance()));
  protected readonly placedTab: Signal<PaneTab | null> = computed(() => {
    const tab = this.tab();
    this.version();
    return !Object.isNull(tab) && !Object.isNull(tab.view) && (tab.showsPage || tab.controller.asksForm) && Object.isNull(this.refusal()) ? tab : null;
  });
  protected readonly isPageShown: Signal<boolean> = computed(() => this.isShown() && !Object.isNull(this.placedTab()));
  protected readonly suggester: WritableSignal<EntrySuggester | null> = signal(null);
  protected readonly refusal: Signal<RefusedPage | null> = computed(() => this.pages.refusals().get(this.instance()) ?? null);
  // The address of a page that isn't there: the refused one, or the one the tab opens with, until its page says its own.
  protected readonly awaitedAddress: Signal<string | null> = computed(() => {
    const tab = this.tab();
    this.version();
    return this.refusal()?.url ?? (String.isNullOrEmpty(tab?.controller.status.url) ? tab?.startAddress() ?? null : null);
  });
  protected readonly favorites: Signal<readonly NewPageEntry[]> = computed(() => NewPageEntry.favorites(this.bookmarks.tree(), this.bookmarks.images()));
  protected readonly closedPages: Signal<readonly NewPageEntry[]> = computed(() => NewPageEntry.closed(this.pages.closedPages.pages(), this.bookmarks.images()));
  protected readonly menuPages: Signal<readonly NewPageEntry[]> = computed(() =>
    this.pages.closedPages.pages().slice(0, Resources.menuClosedPages).map(t => NewPageEntry.of(t, this.bookmarks.images())));
  protected readonly keptGroups: Signal<readonly KeptGroupEntry[]> = computed(() => {
    const images: ReadonlyMap<string, string> = this.bookmarks.images();
    return this.pages.keptGroups.groups().map(t => new KeptGroupEntry(t, images));
  });
  protected readonly restorableGroups: Signal<ReadonlySet<string>> = this.pages.keptGroups.restorable;
  // Only the person's own tabs come back, so only they list them.
  protected readonly listsClosed: Signal<boolean> = computed(() => {
    const tab = this.tab();
    this.version();
    return !Object.isNull(tab) && this.pages.isOwn(tab);
  });
  // Whether the tab shows the new tab page: one of the person's own without an address.
  protected readonly isNewPage: Signal<boolean> = computed(() => {
    const tab = this.tab();
    this.version();
    return this.showsNewPage() && !Object.isNull(tab) && !this.pages.isBlank(tab.id) && tab.controller.status.state === PaneState.Empty && this.pages.isOwn(tab) && Object.isNull(this.refusal());
  });
  // The new tab page lists them all, so the menu does when that is off.
  protected readonly menuGroups: Signal<readonly KeptGroupEntry[]> = computed(() => this.showsNewPage() ? this.keptGroups().slice(0, Resources.menuGroups) : this.keptGroups());
  protected readonly offersAllGroups: Signal<boolean> = computed(() => this.showsNewPage() && !this.isNewPage());
  protected readonly hint: Signal<string | null> = computed(() => this.isNewPage() ? Resources.emptyPageHint : null);
  protected readonly isLoading: Signal<boolean> = computed(() => {
    const tab = this.tab();
    this.version();
    return tab?.controller.status.state === PaneState.Loading || tab?.controller.isGoingOn === true;
  });
  protected readonly openLink: (url: string) => Promise<void> = url => this.context.openLinkAsync(url, { place: LinkPlace.System });
  protected readonly addBookmark: () => Promise<Bookmark | null> = () => this.pages.bookmarkAsync(this.instance());
  protected readonly activity: Signal<PageActivity | null> = computed(() => {
    const tab = this.tab();
    this.version();
    const activity: PageActivity | undefined = this.pages.activities().get(this.instance());
    return Object.isNull(tab) || Object.isUndefined(activity) ? null : activity;
  });
  protected readonly blocking: Signal<PageBlocking | null> = computed(() => this.pages.blockings.pages().get(this.instance()) ?? null);
  protected readonly deleteGroup: (id: string) => Promise<void> = t => this.settleAsync(this.pages.keptGroups.deleteAsync(t));
  protected readonly restoreGroup: (id: string) => Promise<void> = t => this.settleAsync(this.pages.keptGroups.restoreAsync(t));
  protected readonly readPermissions: () => Promise<readonly SiteDetail[]> = () => this.pages.readPermissionsAsync(this.tab());
  protected readonly choosePermission: (detail: SiteDetail) => Promise<void> = t => this.pages.choosePermissionAsync(this.tab(), t);
  // Whether an earlier answer to what a page may use doesn't count in the tab until the person opens an address there.
  protected readonly keepsAsking: Signal<boolean> = computed(() => {
    const tab = this.tab();
    return !Object.isNull(tab) && this.pages.keepsAsking(tab);
  });
  protected readonly stopFailure = Resources.stopFailure;
  protected readonly stopFailureGlyph = Resources.pageErrorGlyph;
  protected readonly share: Signal<PageShare | TargetRecipient | null> = computed(() => {
    const tab = this.tab();
    const share = this.pages.targets.tabs().get(this.instance())?.recipient ?? this.pages.shares().get(this.instance());
    return Object.isNull(tab) || Object.isUndefined(share) ? null : share;
  });
  // Whether the agent the tab is shared with acted in it, so it keeps to the workspace's sites until the person takes it over.
  protected readonly isHeld: Signal<boolean> = computed(() => this.pages.listings.isHeld(this.instance()));
  protected readonly sharedAgent: Signal<string | null> = computed(() => this.isHeld() ? this.share()?.agentName ?? null : null);
  private readonly stopSubject = computed(() => PageComponent.subjectOf(this.share()));
  protected readonly failedStop = linkedSignal({ source: this.stopSubject, computation: (): boolean => false });
  // The host the shared tab shows, while the person lets the agent use that site.
  protected readonly sharedSite: Signal<string | null> = computed(() => {
    const tab = this.tab();
    const share = this.pages.shares().get(this.instance());
    this.version();
    if (Object.isNull(tab) || Object.isUndefined(share) || this.pages.targets.tabs().get(this.instance())?.recipient)
      return null;
    const url: URL | null = URL.parse(tab.controller.status.url);
    return !Object.isNull(url) && share.sites.includes(url.origin) ? url.host : null;
  });
  protected readonly mark: Signal<PageActivity | null> = computed(() => {
    const tab = this.placedTab();
    this.version();
    if (Object.isNull(tab))
      return null;
    const activity: PageActivity | undefined = this.pages.activities().get(this.instance());
    return !Object.isUndefined(activity) && (activity.action === PageAction.Clicking || activity.action === PageAction.Typing) && !Object.isNull(activity.box) ? activity : null;
  });

  public readonly instance = input.required<string>();
  public readonly title = input<string>("");

  public constructor() {
    inject(Announcer);
    this.destroyRef.onDestroy(this.context.onSettingChanged(Resources.newTabPageSetting, () => this.showsNewPage.set(this.readNewPage())));
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.release();
      const tab = this.tab();
      if (!Object.isNull(tab))
        this.pages.release(tab);
      this.pages.releaseAsleep(this.instance());
    });
    const noteInput = (): void => {
      this.hasInput = true;
    };
    for (const name of Resources.personInputEvents)
      document.addEventListener(name, noteInput, true);
    this.destroyRef.onDestroy(() => {
      for (const name of Resources.personInputEvents)
        document.removeEventListener(name, noteInput, true);
    });
    effect(() => {
      const instance = this.instance();
      this.hasInput = false;
      untracked(() => this.show(instance));
    });
    // A tab that slept opens its page again as it comes into view.
    effect(() => {
      const isWaking: boolean = this.isShown() && this.pages.sleeping.instances().has(this.instance());
      if (isWaking)
        untracked(() => {
          this.isFinding.set(false);
          this.tab.set(null);
          this.show(this.instance());
        });
    });
    let wasElsewhere: boolean = false;
    // Noldova Desktop brings an open document forward rather than creating it again, and keeps the tab of one that closes and opens again at
    // once, so a page opened again under the instance of a tab that couldn't open, or whose page closed, shows here.
    effect(() => {
      const opened: OpenedPage | null = this.pages.opened();
      untracked(() => {
        if (opened?.instance !== this.instance())
          return;
        const tab = this.tab();
        if (!Object.isNull(tab) && !this.pages.isShown(tab)) {
          this.isFinding.set(false);
          this.tab.set(null);
          this.pages.release(tab);
          this.show(opened.instance);
        } else if (this.isForgotten() && !wasElsewhere) {
          this.isForgotten.set(false);
          this.show(opened.instance);
        }
      });
    });
    effect(() => {
      const isElsewhere: boolean = this.isElsewhere();
      untracked(() => {
        if (isElsewhere) {
          const hadFocus: boolean = this.host.contains(this.host.ownerDocument.activeElement);
          this.isFinding.set(false);
          this.tab.set(null);
          if (hadFocus)
            afterNextRender(() => this.pageState()?.focusClose(), { injector: this.injector });
        } else if (wasElsewhere) {
          this.isForgotten.set(false);
          this.show(this.instance());
        }
        wasElsewhere = isElsewhere;
      });
    });
    effect(onCleanup => {
      const tab = this.tab();
      if (Object.isNull(tab))
        return;
      this.entered = null;
      onCleanup(tab.controller.onChange(t => {
        this.entered?.follow(tab.controller.isGoingOn ? PaneState.Loading : t.state);
        this.version.update(u => u + 1);
      }));
      // This effect waits while Noldova Desktop hides the document, but the render effect that places the view doesn't and may have read
      // the page's state by then; so a state that came before this listened is read again.
      this.version.update(t => t + 1);
    });
    effect(() => {
      const tab = this.tab();
      this.version();
      if (!Object.isNull(tab) && !Resources.findableStates.includes(tab.controller.status.state) && this.isFinding())
        untracked(() => this.dropFind());
    });
    effect(() => {
      const tab = this.tab();
      if (tab?.isFindAsked() !== true)
        return;
      tab.isFindAsked.set(false);
      // The menu gives the focus back to the page as it closes, and the bar takes it from there.
      afterNextRender(() => this.openFind(tab), { injector: this.injector });
    });
    effect(onCleanup => {
      const tab = this.tab();
      if (Object.isNull(tab))
        return;
      this.zoom.set(tab.controller.zoom);
      onCleanup(tab.controller.onZoom(t => this.zoom.set(t)));
    });
    effect(onCleanup => {
      const tab = this.tab();
      if (!Object.isNull(tab))
        onCleanup(tab.controller.onKey(t => untracked(() => this.runKey(tab, t.name))));
    });
    effect(onCleanup => {
      const tab = this.tab();
      if (!Object.isNull(tab))
        onCleanup(tab.controller.onHistory(t => untracked(() => this.moveInHistory(t.action))));
    });
    effect(() => {
      if (!Object.isNull(this.placedTab()) && this.host.querySelector(Resources.pageStateSelector)?.contains(this.host.ownerDocument.activeElement) === true)
        untracked(() => this.focusToolbar());
    });
    effect(() => {
      const activity: PageActivity | null = this.activity();
      if ((Object.isNull(activity) || activity.state === PageActivityState.Asking)
        && this.host.querySelector(Resources.agentBarSelector)?.contains(this.host.ownerDocument.activeElement) === true)
        untracked(() => this.focusToolbar());
    });
    effect(onCleanup => {
      const isMarked: boolean = this.isMarked();
      const view: IWebViewHandle | null = this.placedTab()?.view ?? null;
      const mark: PageActivity | null = untracked(() => this.mark());
      if (!isMarked || Object.isNull(view) || Object.isNull(mark))
        return;
      const layer: MarkLayer = MarkLayer.open(view, mark, untracked(() => this.zoom()), error => this.errors.handleError(error));
      this.markLayer = layer;
      onCleanup(() => {
        layer.close();
        this.markLayer = null;
      });
    });
    effect(() => {
      const mark: PageActivity | null = this.mark();
      const zoom: number = this.zoom();
      if (!Object.isNull(mark))
        untracked(() => this.markLayer?.update(mark, zoom));
    });
    afterRenderEffect(() => {
      this.version();
      const view: IWebViewHandle | null = this.tab()?.view ?? null;
      const isPlaced: boolean = !Object.isNull(this.placedTab());
      if (view !== this.trackedView) {
        this.release();
        this.trackedView = view;
        if (!Object.isNull(view))
          this.tracker = new PlaceholderTracker(this.view().nativeElement, view);
      }
      untracked(() => this.followEntered(isPlaced));
      this.tracker?.place(isPlaced);
      if (isPlaced)
        untracked(() => {
          this.focusPlaced();
          this.tab()?.controller.askFormAsync().catch((error: unknown) => this.errors.handleError(error));
        });
    });
  }

  public ngOnInit(): void {
    this.watchView();
  }

  protected pressKey(event: KeyboardEvent): void {
    const tab = this.tab();
    if (Object.isNull(tab) || event.defaultPrevented || event.isComposing || event.repeat)
      return;
    const name: string | null = PageKeys.nameOf(event, this.platform);
    if (!Object.isNull(name)) {
      event.preventDefault();
      this.runKey(tab, name);
    }
    else if (event.key === Resources.escapeKey && ![...this.host.querySelectorAll(Resources.inputSelector)].some(t => t === event.target) && this.toolbar()?.stopPage() === true)
      event.preventDefault();
  }

  protected focusPage(): void {
    const view: HTMLElement | null = Object.isNull(this.placedTab()) ? null : this.webView();
    if (Object.isNull(view))
      this.focusToolbar();
    else
      view.focus({ preventScroll: true });
  }

  protected focusToolbar(): void {
    this.toolbar()?.focusReload();
  }

  // The box that asks whether to send a form again gives the page the focus as it closes, and says nothing of the person's Cancel. The engine
  // moves that focus into the page's own frame, so the view's element hears no focus event, but the window loses its own. After the person's
  // yes, the page's load shows it again at once.
  protected endFormQuestion(): void {
    const tab = this.tab();
    if (Object.isNull(tab) || !tab.controller.asksForm || this.host.ownerDocument.activeElement !== this.webView())
      return;
    tab.controller.endFormQuestion();
    this.focusToolbar();
  }

  protected reloadPage(): void {
    this.toolbar()?.reloadPage();
  }

  protected openFind(tab: PaneTab): void {
    if (!Resources.findableStates.includes(tab.controller.status.state))
      return;
    const bar: FindBarComponent | undefined = this.findBar();
    if (Object.isUndefined(bar))
      this.isFinding.set(true);
    else
      bar.focus();
  }

  protected closeFind(): void {
    this.isFinding.set(false);
    this.focusToolbar();
  }

  // The bar goes once its page no longer has a document to find on, and gives Reload the focus it held.
  private dropFind(): void {
    const hadFocus: boolean = this.host.querySelector(Resources.findBarSelector)?.contains(this.host.ownerDocument.activeElement) === true;
    this.isFinding.set(false);
    if (hadFocus)
      this.focusToolbar();
  }

  protected enter(tab: PaneTab, text: string): void {
    this.follow(tab, this.pages.enterAsync(tab, text));
  }

  protected search(tab: PaneTab, words: string): void {
    this.follow(tab, this.pages.searchAsync(tab, words));
  }

  protected showTab(instance: string): void {
    this.pages.showTab(instance);
  }

  private follow(tab: PaneTab, entering: Promise<EntryAnswer>): void {
    const entered: EnteredLoad = new EnteredLoad();
    this.entered = entered;
    entering.then(answer => {
      entered.isStarted = answer === EntryAnswer.Gone;
      this.version.update(t => t + 1);
      if (answer === EntryAnswer.Gone || answer === EntryAnswer.Left)
        this.toolbar()?.followPage(tab.controller);
      else if (answer === EntryAnswer.Refused)
        this.toolbar()?.markRefused(tab.controller);
    }).catch((error: unknown) => this.errors.handleError(error));
  }

  protected leaveEntry(tab: PaneTab): void {
    this.entered = null;
    this.pages.leaveEntry(tab);
  }

  protected turnBlocking(tab: PaneTab, isOn: boolean): void {
    this.pages.turnBlockingAsync(tab, isOn).catch((error: unknown) => this.errors.handleError(error));
  }

  protected turnTracking(tab: PaneTab, isOn: boolean): void {
    this.pages.turnTrackingAsync(tab, isOn).catch((error: unknown) => this.errors.handleError(error));
  }

  protected report(error: unknown): void {
    this.errors.handleError(error);
  }

  // The person went to the address field after they entered an address, to type another, so its page leaves the focus there.
  protected keepFocus(): void {
    this.entered = null;
  }

  // The person types on, so the focus stays with them.
  protected keepEntry(tab: PaneTab): void {
    this.entered = null;
    this.pages.keepFileTab(tab.id);
  }

  protected openDownloadPage(url: string): void {
    this.pages.openLinkAsync(url).catch((error: unknown) => this.errors.handleError(error));
  }

  protected openPopup(tab: PaneTab, url: string): void {
    this.pages.openPopup(tab, url);
    this.focusToolbarAfterSign();
  }

  protected allowPopups(tab: PaneTab, url: string): void {
    this.pages.allowPopups(tab, url);
    this.focusToolbarAfterSign();
  }

  // The sign's menu gives the focus back to the sign as it closes, and the sign goes with its pop-up once the toolbar renders.
  private focusToolbarAfterSign(): void {
    afterNextRender(() => this.focusToolbar(), { injector: this.injector });
  }

  protected allowSite(tab: PaneTab, origin: string): void {
    this.pages.allowSiteAsync(tab, origin).catch((error: unknown) => this.errors.handleError(error));
  }

  protected openExternal(url: string): void {
    this.context.openLinkAsync(url, { place: LinkPlace.System }).catch((error: unknown) => this.errors.handleError(error));
  }

  // The page takes the place of the button that had the focus.
  protected openEntry(tab: PaneTab, entry: NewPageEntry): void {
    this.focusToolbar();
    this.follow(tab, this.pages.goToAsync(tab, entry.url));
  }

  protected reopen(tab: PaneTab, entry: NewPageEntry): void {
    this.pages.reopenAsync(entry.key, tab).catch((error: unknown) => this.errors.handleError(error));
  }

  protected reopenGroup(tab: PaneTab, id: string): void {
    this.pages.reopenGroupAsync(id, tab).catch((error: unknown) => this.errors.handleError(error));
  }

  protected showClosedGroups(): void {
    this.pages.openOwn();
  }

  protected openGroupPage(tab: PaneTab, instance: string): void {
    this.pages.openKeptPageAsync(instance, tab).catch((error: unknown) => this.errors.handleError(error));
  }

  protected openBehind(entry: NewPageEntry): void {
    this.pages.openLinkAsync(entry.url, true, true).catch((error: unknown) => this.errors.handleError(error));
  }

  protected chooseFile(tab: PaneTab): void {
    this.pages.chooseFileAsync(tab).catch((error: unknown) => this.errors.handleError(error));
  }

  protected answerRefusal(tab: PaneTab, url: string | null): void {
    this.pages.dismissRefusal(this.instance());
    this.focusToolbar();
    if (!Object.isNull(url))
      this.follow(tab, this.pages.goToAsync(tab, url));
  }

  protected stopAgent(isTakingOver: boolean): void {
    this.pages.stop(this.instance(), isTakingOver);
  }

  protected async stopSharingAsync(shown: PageShare | TargetRecipient | null): Promise<void> {
    const subject = PageComponent.subjectOf(shown);
    this.failedStop.set(false);
    if (!await this.pages.stopSharingAsync(this.instance(), shown) && subject === this.stopSubject())
      this.failedStop.set(true);
  }

  protected showBookmarks(): void {
    this.pages.showBookmarks();
  }

  protected showHistory(): void {
    this.pages.showHistory();
  }

  protected openSettings(): void {
    this.context.runCommandAsync(Resources.openSettingsCommand, { [Resources.settingsPageArgument]: Resources.browserSettingsPage })
      .catch((error: unknown) => this.errors.handleError(error));
  }

  protected clearBrowsingData(tab: PaneTab): void {
    const clearing: DataClearing | null = this.pages.clearingFor(tab);
    if (Object.isNull(clearing))
      return;
    const dialog = this.dialogs.open(BrowsingDataDialogComponent, Resources.clearDataInitialFocus);
    dialog.componentRef?.setInput("clearing", clearing);
    dialog.componentRef?.setInput("preset", Resources.usualClearing);
    const stop: () => void = this.destroyRef.onDestroy(() => dialog.close());
    dialog.closed.subscribe(() => stop());
    dialog.componentInstance?.ended.subscribe(() => dialog.close());
  }

  protected close(): void {
    this.context.closeDocument(Resources.pageDocument, this.instance());
  }

  private static subjectOf(shown: PageShare | TargetRecipient | null): PageShare | string | null {
    return shown instanceof TargetRecipient ? shown.shareId : shown;
  }

  // Noldova Desktop keeps a tab that isn't in front in its place and only hides it, with no change detection, so an effect of this component would
  // wait until the tab shows again.
  private watchView(): void {
    const watch: EffectRef = effect(() => {
      const instance: string = this.instance();
      const isShown: boolean = this.isShown();
      untracked(() => this.pages.sleeping.noteView(instance, isShown));
    }, { injector: this.environment });
    this.destroyRef.onDestroy(() => {
      watch.destroy();
      this.pages.sleeping.noteView(this.instance(), false);
    });
  }

  private async settleAsync(change: Promise<void>): Promise<void> {
    try {
      await change;
    }
    catch (error) {
      this.errors.handleError(error);
    }
  }

  private readNewPage(): boolean {
    return this.context.readSetting(Resources.newTabPageSetting) === true;
  }

  private show(instance: string): void {
    this.pages.showAsync(instance).then(tab => {
      if (Object.isNull(tab))
        this.showNone(instance);
      else if (this.isDestroyed)
        this.pages.release(tab);
      else {
        tab.hasDraft = () => this.toolbar()?.hasDraft === true;
        this.suggester.set(this.pages.suggesterFor(tab));
        this.tab.set(tab);
        void this.pages.blockings.readAsync(instance);
        if (tab.controller.status.state === PaneState.Empty && !this.pages.hasAddress(tab))
          afterNextRender(() => this.toolbar()?.focusAddress(), { injector: this.injector });
      }
    }).catch((error: unknown) => {
      // A page whose record can't be read can't open again, as one with no record can't.
      this.showNone(instance);
      this.errors.handleError(error);
    });
  }

  // The page may have closed and opened again while this tab was still opening it.
  private showNone(instance: string): void {
    if (!this.isDestroyed && this.pages.isWaiting(instance))
      this.show(instance);
    else
      this.isForgotten.set(!this.isDestroyed);
  }

  // What the person entered goes on in its page, so they scroll and press keys there at once, unless they moved on meanwhile. A search that
  // opened a new tab and a closed tab they opened again do so too.
  private focusPlaced(): void {
    const entered: EnteredLoad | null = this.entered;
    const isEntered: boolean = entered?.isStarted === true && !entered.isFocused && this.toolbar()?.holdsEntryFocus === true;
    if (entered?.isStarted === true) {
      entered.isFocused = true;
      if (entered.isLoaded)
        this.entered = null;
    }
    const isAsked: boolean = this.pages.takeFocus(this.instance());
    if ((isAsked && !(this.hasInput && this.isFocusElsewhere())) || isEntered)
      this.webView()?.focus({ preventScroll: true });
  }

  // Before a new page shows, the focus rests nowhere, on the page's place or what holds it, or on Reload, which the page's state gives it to.
  private isFocusElsewhere(): boolean {
    const focused: Element | null = this.host.ownerDocument.activeElement;
    return !Object.isNull(focused) && !focused.contains(this.view().nativeElement) && this.toolbar()?.holdsReload(focused) !== true;
  }

  // A page that took the focus and then can't open gives it to the address field, where the person corrects the address.
  private followEntered(isPlaced: boolean): void {
    const entered: EnteredLoad | null = this.entered;
    if (!isPlaced && entered?.isStarted === true && entered.isFailed) {
      this.entered = null;
      if (this.webView() === this.host.ownerDocument.activeElement)
        this.toolbar()?.focusAddress();
    }
  }

  private webView(): HTMLElement | null {
    return this.view().nativeElement.querySelector<HTMLElement>(Resources.webViewSelector);
  }

  private moveInHistory(action: WebViewAction.Back | WebViewAction.Forward): void {
    if (action === WebViewAction.Back)
      this.toolbar()?.goBack();
    else
      this.toolbar()?.goForward();
  }

  private runKey(tab: PaneTab, name: string): void {
    if (name === Resources.reloadKey)
      this.toolbar()?.reloadPage();
    else if (name === Resources.newPageKey)
      this.pages.openNew(tab);
    else if (name === Resources.reopenKey)
      this.pages.reopenAsync(null).catch((error: unknown) => this.errors.handleError(error));
    else if (name === Resources.focusAddressKey)
      this.toolbar()?.focusAddress();
    else if (name === Resources.findKey)
      this.openFind(tab);
    else if (name === Resources.resetZoomKey)
      this.toolbar()?.resetZoom();
    else if (name === Resources.developerToolsKey)
      this.toolbar()?.toggleDeveloperTools();
    else if (name === Resources.stopKey)
      this.toolbar()?.stopPage();
  }

  private release(): void {
    this.tracker?.dispose();
    this.tracker = null;
    this.trackedView = null;
  }
}
