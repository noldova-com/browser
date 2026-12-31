/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TemplatePortal } from "@angular/cdk/portal";
import {
  Component, DestroyRef, ElementRef, ErrorHandler, Injector, type OutputEmitterRef, type Signal, type TemplateRef, ViewContainerRef, type WritableSignal, afterNextRender, afterRenderEffect, computed, effect, inject, input,
  output, signal, untracked, viewChild
} from "@angular/core";
import { BlockingState, type Bookmark, type PageBlocking, SiteList } from "@noldova/browser.protocol";
import { WebViewDismissal } from "@noldova/desktop.window";
import {
  AnchoredOverlay, AnnouncementPoliteness, Announcer, ClipboardWriter, type CompletionChoice, CompletionListComponent, DropdownRadius, IconButtonComponent, type IconName, MenuComponent,
  MenuGroupComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, OverlayAlignment, OverlayAnchoring, OverlaySide, PopoverTriggerDirective, ProgressComponent, ToolbarButtonComponent, ToolbarDirective, ToolbarItemDirective, TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { EntryRowKind } from "../../enums/entry-row-kind.ts";
import { PaneState } from "../../enums/pane-state.ts";
import { ZoomStep } from "../../enums/zoom-step.ts";
import type { KeptGroupEntry } from "../../models/kept-group-entry.ts";
import type { NewPageEntry } from "../../models/new-page-entry.ts";
import type { EntryRow } from "../../models/entry-row.ts";
import { FieldEdit } from "../../models/field-edit.ts";
import { PaneStatus } from "../../models/pane-status.ts";
import type { PopupOffer } from "../../models/popup-offer.ts";
import type { Bookmarks } from "../../services/bookmarks.ts";
import type { EntrySuggester } from "../../services/entry-suggester.ts";
import type { SiteDetail } from "../../models/site-detail.ts";
import { PageBlockings } from "../../services/page-blockings.ts";
import { SitePermissions } from "../../services/site-permissions.ts";
import type { Downloads } from "../../services/downloads.ts";
import { PageKeys } from "../../services/page-keys.ts";
import type { PaneController } from "../../services/pane-controller.ts";
import { BookmarkBoxComponent } from "../bookmark-box/bookmark-box.component.ts";
import { DownloadsComponent } from "../downloads/downloads.component.ts";
import { SiteDetailsComponent } from "../site-details/site-details.component.ts";

@Component({
  selector: "nol-browser-toolbar",
  imports: [
    BookmarkBoxComponent, CompletionListComponent, DownloadsComponent, IconButtonComponent, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, PopoverTriggerDirective, ProgressComponent,
    SiteDetailsComponent, ToolbarButtonComponent, ToolbarDirective, ToolbarItemDirective, TooltipDirective
  ],
  templateUrl: "./pane-toolbar.component.html",
  styleUrl: "./pane-toolbar.component.css",
  host: {
    "class": "nol-browser-toolbar"
  }
})
export class PaneToolbarComponent {
  private static count: number = 0;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly injector: Injector = inject(Injector);
  private readonly viewContainer: ViewContainerRef = inject(ViewContainerRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly announcer: Announcer = inject(Announcer);
  private readonly clipboard: ClipboardWriter = inject(ClipboardWriter);
  private readonly current: WritableSignal<PaneStatus> = signal(PaneStatus.unavailable);
  private readonly row: Signal<ElementRef<HTMLElement>> = viewChild.required("row", { read: ElementRef<HTMLElement> });
  private readonly buttons: Signal<ElementRef<HTMLElement>> = viewChild.required("buttons", { read: ElementRef<HTMLElement> });
  private readonly back: Signal<ElementRef<HTMLElement> | undefined> = viewChild("back", { read: ElementRef<HTMLElement> });
  private readonly forward: Signal<ElementRef<HTMLElement> | undefined> = viewChild("forward", { read: ElementRef<HTMLElement> });
  private readonly reload: Signal<ElementRef<HTMLElement>> = viewChild.required("reload", { read: ElementRef<HTMLElement> });
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("addressField", { read: ElementRef<HTMLInputElement> });
  private readonly addressBox: Signal<ElementRef<HTMLElement>> = viewChild.required("addressBox", { read: ElementRef<HTMLElement> });
  private readonly suggestions: Signal<TemplateRef<unknown>> = viewChild.required<TemplateRef<unknown>>("suggestions");
  private readonly moreButton: Signal<ElementRef<HTMLElement>> = viewChild.required("more", { read: ElementRef<HTMLElement> });
  private readonly unit: Signal<ElementRef<HTMLElement>> = viewChild.required("unit", { read: ElementRef<HTMLElement> });
  private readonly taken: Signal<ElementRef<HTMLElement>> = viewChild.required("taken", { read: ElementRef<HTMLElement> });
  private readonly place: Signal<ElementRef<HTMLElement>> = viewChild.required("place", { read: ElementRef<HTMLElement> });
  private readonly details: Signal<PopoverTriggerDirective | undefined> = viewChild("shield", { read: PopoverTriggerDirective });
  private readonly starTrigger: Signal<PopoverTriggerDirective | undefined> = viewChild("star", { read: PopoverTriggerDirective });
  private readonly downloadsTrigger: Signal<PopoverTriggerDirective | undefined> = viewChild("downloadsTrigger", { read: PopoverTriggerDirective });
  private readonly words: Signal<ElementRef<HTMLElement> | undefined> = viewChild("words", { read: ElementRef<HTMLElement> });
  // The bookmark the star's box opened for, which it keeps while the tab goes to another page.
  private readonly boxedId: WritableSignal<number | null> = signal(null);
  private boxOpenings: number = 0;
  private readonly draft: WritableSignal<string | null> = signal(null);
  private readonly number: number = PaneToolbarComponent.count++;
  private readonly loadGroup: string = `${Resources.securityId}${this.number}${Resources.loadGroup}`;
  // Counts the page's navigations while the list of downloads is open: each ends the wait for the person's click or Escape in the page, and a new one starts.
  private readonly navigations: WritableSignal<number> = signal(0);
  private readonly overlay: WritableSignal<AnchoredOverlay | null> = signal(null);
  private isEntered: boolean = false;
  private isSelecting: boolean = false;
  private stopPresses: number = 0;
  private standingStop: number | null = null;

  protected readonly isNarrow: WritableSignal<boolean> = signal(false);
  // The window's buttons leave this row, which is the window's too while the tabs are in a panel, too little room beside them.
  protected readonly isBelowButtons: WritableSignal<boolean> = signal(false);
  protected readonly isRevealed: WritableSignal<boolean> = signal(false);
  // How many of Forward and Back, in that order, stand in More, since the narrow row has no room for them.
  protected readonly movedCount: WritableSignal<number> = signal(0);
  protected readonly isCompact: WritableSignal<boolean> = signal(false);
  protected readonly isEditing: WritableSignal<boolean> = signal(false);
  protected readonly resources: typeof Resources = Resources;
  protected readonly smallRadius: DropdownRadius = DropdownRadius.Small;
  protected readonly listId: string = `${Resources.suggestionsId}${this.number}`;
  protected readonly listWidth: WritableSignal<number> = signal(0);
  protected readonly choices: Signal<readonly CompletionChoice[]> = computed(() => this.suggester()?.rows().map(t => t.choice) ?? []);
  protected readonly isListShown: Signal<boolean> = computed(() => this.isEditing() && this.choices().length > 0);
  // The list stands above the address where it has more room, as in the lower part of a split window.
  protected readonly isListAbove: Signal<boolean> = computed(() => this.overlay()?.placedSide() === OverlaySide.above);
  protected readonly activeId: Signal<string | null> = computed(() => {
    const active: number = this.suggester()?.active() ?? -1;
    return this.isListShown() && active >= 0 ? CompletionListComponent.optionId(this.listId, active) : null;
  });
  protected readonly zoomSteps: typeof ZoomStep = ZoomStep;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly securityId: string = `${Resources.securityId}${this.number}`;
  protected readonly zoom: WritableSignal<number> = signal(1);
  protected readonly zoomPercent: Signal<string> = computed(() => Resources.formatZoom(this.zoom()));
  protected readonly zoomKeys: Readonly<Record<ZoomStep, string>> = PageKeys.zoomKeysOf(PageKeys.platformOf(navigator.platform));
  protected readonly findKey: string = PageKeys.findKeyOf(PageKeys.platformOf(navigator.platform));
  protected readonly developerToolsKey: string = PageKeys.developerToolsKeyOf(PageKeys.platformOf(navigator.platform));
  protected readonly popup: Signal<PopupOffer | null> = computed(() => this.status().popup);
  protected readonly popupSite: Signal<string | null> = computed(() => SiteList.siteOf(this.status().url));
  protected readonly status: Signal<PaneStatus> = this.current.asReadonly();
  // The site the shield speaks of: none for a page that neither blocking nor tracking protection reaches, or while Settings turns both off
  // everywhere, unless its pages can ask the person for something.
  protected readonly blockedSite: Signal<string | null> = computed(() => {
    const isOff: boolean = Resources.isShieldOff(this.blocking());
    return (isOff && !SitePermissions.canAsk(this.status().url)) || !this.hasPage() ? null : PageBlockings.siteOf(this.status().url);
  });
  protected readonly blockingGlyph: Signal<IconName> = computed(() => {
    const blocking: PageBlocking | null = this.blocking();
    const isTrackingStopped: boolean = blocking?.tracking === BlockingState.On && !blocking.isTrackingPending;
    // With both turned off everywhere, the shield only opens what the site's pages may use.
    if (Resources.isShieldOff(blocking))
      return Resources.siteDetailsGlyph;
    return (blocking?.state === BlockingState.Off ? isTrackingStopped : blocking?.state === BlockingState.On) ? Resources.blockingGlyph : Resources.blockingOffGlyph;
  });
  protected readonly blockingTitle: Signal<string> = computed(() => Resources.formatShield(this.blocking()));
  // The bookmark of the page the tab shows, or null while it isn't kept.
  protected readonly bookmark: Signal<Bookmark | null> = computed(() => this.bookmarks()?.findPage(this.status().url) ?? null);
  protected readonly boxed: Signal<Bookmark | null> = computed(() => {
    const id: number | null = this.boxedId();
    return Object.isNull(id) ? null : this.bookmarks()?.tree().find(id) ?? null;
  });
  protected readonly canBookmark: Signal<boolean> = computed(() => !Object.isNull(this.addBookmark()) && this.hasPage() && Resources.webSchemes.includes(URL.parse(this.status().url)?.protocol ?? ""));
  protected readonly hasDownloads: Signal<boolean> = computed(() => (this.downloads()?.rows().length ?? 0) > 0);
  // The download this page asks about, for which the list opens by itself.
  private readonly question: Signal<string | null> = computed(() => {
    const view: string | null = this.viewId();
    return Object.isNull(view) ? null : this.downloads()?.waitingIn(view) ?? null;
  });
  protected readonly isLoading: Signal<boolean> = computed(() => this.status().state === PaneState.Loading || this.controller().isGoingOn);
  protected readonly hasPage: Signal<boolean> = computed(() => this.status().state !== PaneState.Empty && this.status().state !== PaneState.Unavailable);
  protected readonly isFindable: Signal<boolean> = computed(() => Resources.findableStates.includes(this.status().state));
  protected readonly isAvailable: Signal<boolean> = computed(() => this.status().state !== PaneState.Unavailable);
  // An address the person entered shows until its page arrives, and the lock speaks only of the page that shows.
  protected readonly shown: Signal<string> = computed(() => Resources.displayAddress(this.controller().loadingAddress ?? this.shownAddress() ?? this.status().url));
  protected readonly shownHost: Signal<string | null> = computed(() => {
    const url: string = this.shown();
    if (!Object.isNull(this.draft()) || !URL.canParse(url))
      return null;
    const host: string = new URL(url).host;
    return String.isNullOrEmpty(host) ? null : host;
  });
  protected readonly address: Signal<string> = computed(() => this.draft() ?? this.shown());
  private readonly shownPage: Signal<string> = computed(() => this.address() === this.status().url ? this.address() : "");
  protected readonly isInsecure: Signal<boolean> = computed(() => this.shownPage().startsWith(Resources.insecureScheme));
  protected readonly isSecure: Signal<boolean> = computed(() => this.shownPage().startsWith(Resources.secureScheme));
  // An entered address that Noldova Desktop refused shows as the refused page, whose heading says why, so the field names that heading
  // while the pane shows that refusal.
  private readonly isAnswerRefused: WritableSignal<boolean> = signal(false);
  private readonly isEnteredRefused: Signal<boolean> = computed(() => !Object.isNull(this.draft()) && this.isAnswerRefused() && Object.isNull(this.status().refusedAddress)
    && this.status().state === PaneState.Refused);
  protected readonly isRefused: Signal<boolean> = computed(() => !Object.isNull(this.draft()) && !Object.isNull(this.status().refusedAddress) || this.isEnteredRefused());
  protected readonly describedBy: Signal<string | null> = computed(() => {
    const ids: string[] = [];
    const notice: string | null = this.noticeId();
    if (this.isInsecure())
      ids.push(this.securityId);
    const refusal: string | null = this.refusalId();
    if (this.isEnteredRefused() && !Object.isNull(refusal))
      ids.push(refusal);
    else if (this.isRefused() && !Object.isNull(notice))
      ids.push(notice);
    return ids.length === 0 ? null : ids.join(Resources.idListSeparator);
  });
  protected readonly addressLabel: Signal<string> = computed(() => String.isNullOrEmpty(this.shown()) ? Resources.address : this.shown());
  protected readonly canOpenExternal: Signal<boolean> = computed(() => {
    const url = this.status().url;
    return !Object.isNull(this.openLink()) && this.hasPage() && (url.startsWith(Resources.insecureScheme) || url.startsWith(Resources.secureScheme));
  });

  public readonly controller = input.required<PaneController>();
  public readonly openLink = input<((url: string) => Promise<void>) | null>(null);
  // An app that is a browser itself sends no page to another one.
  public readonly isBrowserApp = input<boolean>(false);
  public readonly noticeId = input<string | null>(null);
  public readonly refusalId = input<string | null>(null);
  public readonly shownAddress = input<string | null>(null);
  // What the field says while it is empty, where the page itself doesn't say it.
  public readonly hint = input<string | null>(null);
  public readonly suggester = input<EntrySuggester | null>(null);
  public readonly addressEntered = output<string>();
  public readonly searchEntered = output<string>();
  public readonly tabChosen = output<string>();
  public readonly entryLeft = output<void>();
  public readonly bookmarks = input<Bookmarks | null>(null);
  // Keeps the page the tab shows, and answers null when it can't be kept.
  public readonly addBookmark = input<(() => Promise<Bookmark | null>) | null>(null);
  public readonly bookmarksRequested = output<void>();
  public readonly listsClosed = input<boolean>(false);
  public readonly closedPages = input<readonly NewPageEntry[]>([]);
  public readonly closedGroups = input<readonly KeptGroupEntry[]>([]);
  // Whether the new tab page has a list of all groups to go to.
  public readonly offersAllGroups = input<boolean>(false);
  public readonly closedPageRequested = output<NewPageEntry>();
  public readonly closedGroupRequested = output<string>();
  public readonly closedGroupsRequested = output<void>();
  public readonly historyRequested = output<void>();
  public readonly clearBrowsingData = output<void>();
  public readonly settingsRequested = output<void>();
  public readonly findRequested = output<void>();
  public readonly blocking = input<PageBlocking | null>(null);
  public readonly blockingTurned = output<boolean>();
  public readonly trackingTurned = output<boolean>();
  public readonly readPermissions = input<() => Promise<readonly SiteDetail[]>>(() => Promise.resolve([]));
  public readonly choosePermission = input<(detail: SiteDetail) => Promise<void>>(() => Promise.resolve());
  public readonly isHeld = input<boolean>(false);
  public readonly keepsAsking = input<boolean>(false);
  public readonly failed = output<unknown>();
  public readonly downloads = input<Downloads | null>(null);
  public readonly viewId = input<string | null>(null);
  public readonly downloadPageOpened = output<string>();
  public readonly addressEdited = output<void>();
  // The person went to the address field, by its key, its menu item or a press in it.
  public readonly addressTaken = output<void>();
  public readonly popupOpened = output<string>();
  public readonly popupsAllowed = output<string>();

  public constructor() {
    const resizes: ResizeObserver = new ResizeObserver(() => this.measure());
    afterNextRender(() => {
      for (const target of [this.host, this.unit().nativeElement, this.taken().nativeElement, this.place().nativeElement])
        resizes.observe(target);
    });
    afterRenderEffect(() => {
      this.isInsecure();
      this.isNarrow();
      this.isBelowButtons();
      this.isRevealed();
      this.hasDownloads();
      this.blockedSite();
      this.popup();
      this.words();
      untracked(() => this.measure());
    });
    // The binding writes only an address that differs from the one it rendered last, so a text that something else wrote into the field since then
    // would stay. The draft is read by itself, since one that came and went between two renders leaves the address as it was. What the person types
    // is the draft at once, so it's never written over. A new address in a field the person is in, but hasn't typed in, is selected as a whole again,
    // since the write leaves the caret at its end, where their text would go behind it.
    let written: string = "";
    afterRenderEffect(() => {
      const isDraft: boolean = !Object.isNull(this.draft());
      const address: string = this.address();
      const field: HTMLInputElement = this.field().nativeElement;
      if (field.value !== address)
        field.value = address;
      if (address !== written && !isDraft && untracked(this.isEditing))
        this.selectWhole(field);
      written = address;
    });
    inject(DestroyRef).onDestroy(() => {
      resizes.disconnect();
      this.closeList();
    });
    effect(onCleanup => {
      const suggester: EntrySuggester | null = this.suggester();
      onCleanup(() => suggester?.close());
    });
    effect(() => {
      const isShown: boolean = this.isListShown();
      untracked(() => {
        if (isShown)
          this.openList();
        else
          this.closeList();
      });
    });
    effect(onCleanup => {
      const controller = this.controller();
      this.current.set(controller.status);
      this.standingStop = null;
      this.restore();
      let wasGoingOn: boolean = untracked(() => controller.isGoingOn);
      onCleanup(controller.onChange(t => {
        this.announceLoad(this.current(), t, wasGoingOn, controller.isGoingOn);
        wasGoingOn = controller.isGoingOn;
        this.announcePopup(this.current(), t);
        if (t.state !== PaneState.Refused)
          this.isAnswerRefused.set(false);
        this.current.set(t);
      }));
    });
    // A bookmark removed here or in another window takes its box with it.
    effect(() => {
      if (!Object.isNull(this.boxedId()) && Object.isNull(this.boxed()))
        untracked(() => this.closeBookmark());
    });
    effect(() => {
      const question: string | null = this.question();
      const trigger: PopoverTriggerDirective | undefined = this.downloadsTrigger();
      untracked(() => {
        if (!Object.isNull(question) && !Object.isUndefined(trigger) && this.downloads()?.takeQuestion(question) === true && !trigger.isOpen())
          trigger.openWithoutFocus();
      });
    });
    effect(onCleanup => {
      const trigger: PopoverTriggerDirective | undefined = this.downloadsTrigger();
      if (Object.isUndefined(trigger) || !trigger.isOpen())
        return;
      this.navigations();
      onCleanup(this.controller().watchDismissal(t => {
        if (t === WebViewDismissal.Navigation)
          this.navigations.update(u => u + 1);
        else
          trigger.close();
      }));
    });
    effect(() => {
      const downloads: Downloads | null = this.downloads();
      if (!Object.isNull(downloads) && downloads.announcements().length > 0)
        untracked(() => {
          for (const message of downloads.takeAnnouncements())
            this.announcer.announce(message, AnnouncementPoliteness.Polite);
        });
    });
    effect(onCleanup => {
      const controller = this.controller();
      this.zoom.set(controller.zoom);
      onCleanup(controller.onZoom(t => this.zoom.set(t)));
    });
  }

  public resetZoom(): void {
    this.run(this.controller().resetZoomAsync());
  }

  public toggleDeveloperTools(): void {
    if (this.hasPage())
      this.run(this.controller().toggleDeveloperToolsAsync());
  }

  public focusReload(): void {
    this.reload().nativeElement.focus();
  }

  // Whether the address field holds text the person typed and didn't enter.
  public get hasDraft(): boolean {
    return !Object.isNull(this.draft());
  }

  // Whether the focus is where an entry leaves it: the address field, Reload after a page's row or button, or More after a narrow toolbar's field.
  public get holdsEntryFocus(): boolean {
    const focused: Element | null = this.host.ownerDocument.activeElement;
    return !Object.isNull(focused) && [this.field(), this.reload(), this.moreButton()].some(t => t.nativeElement === focused);
  }

  public holdsReload(element: Element): boolean {
    return this.reload().nativeElement === element;
  }

  public focusAddress(): void {
    this.addressTaken.emit();
    this.measure();
    if (this.isNarrow() && !this.isRevealed()) {
      this.isRevealed.set(true);
      afterNextRender(() => this.selectAddress(), { injector: this.injector });
    }
    else
      this.selectAddress();
  }

  // Marks the address entered last, which Noldova Desktop refused, while the person hasn't changed it since.
  public markRefused(controller: PaneController): void {
    if (controller === this.controller() && this.isEntered)
      this.isAnswerRefused.set(true);
  }

  public followPage(controller: PaneController): void {
    if (controller === this.controller() && this.isEntered)
      this.putBack();
  }

  public goBack(): void {
    if (this.status().canGoBack)
      this.run(this.controller().goBackAsync());
  }

  public goForward(): void {
    if (this.status().canGoForward)
      this.run(this.controller().goForwardAsync());
  }

  public reloadPage(): void {
    if (this.hasPage())
      this.run(this.controller().reloadAsync());
  }

  public stopPage(): boolean {
    if (!this.isLoading())
      return false;
    this.entryLeft.emit();
    const press: number = ++this.stopPresses;
    this.standingStop = press;
    this.run(this.controller().stopAsync().catch((error: unknown) => {
      if (this.standingStop === press)
        this.standingStop = null;
      throw error;
    }));
    return true;
  }

  // The star's box opened, and shows the bookmark once it is there. An answer that comes after the box opened anew says nothing of the new one.
  protected fillBox(): void {
    const bookmark: Bookmark | null = this.bookmark();
    const opening: number = ++this.boxOpenings;
    this.boxedId.set(bookmark?.id ?? null);
    if (Object.isNull(bookmark))
      this.run(this.keepPageAsync().then(t => {
        if (opening !== this.boxOpenings)
          return;
        if (Object.isNull(t))
          this.closeBookmark();
        else
          this.boxedId.set(t.id);
      }));
  }

  protected closeBookmark(): void {
    this.starTrigger()?.close();
    this.boxedId.set(null);
  }

  protected turnBookmark(): void {
    const bookmark: Bookmark | null = this.bookmark();
    this.run(Object.isNull(bookmark) ? this.keepPageAsync()
      : Promise.resolve(this.bookmarks()?.removeAsync(bookmark.id)).then(() => this.announcer.announce(Resources.bookmarkRemoved, AnnouncementPoliteness.Polite)));
  }

  protected closeSiteDetails(): void {
    this.details()?.close();
  }

  protected closeDownloads(): void {
    this.downloadsTrigger()?.close();
  }

  protected openDownloadPage(url: string): void {
    this.closeDownloads();
    this.downloadPageOpened.emit(url);
  }

  protected pathAfter(host: string): string {
    const url: string = this.shown();
    return url.slice(url.indexOf(host) + host.length);
  }

  protected startEditing(): void {
    this.isEditing.set(true);
    this.field().nativeElement.select();
    this.suggester()?.begin();
  }

  protected pressField(): void {
    this.addressTaken.emit();
    this.isSelecting = !this.isEditing();
  }

  protected releaseField(event: MouseEvent): void {
    if (this.isSelecting)
      event.preventDefault();
    this.isSelecting = false;
  }

  protected stopEditing(): void {
    this.dropList();
    this.isEditing.set(false);
    this.isRevealed.set(false);
  }

  protected edit(event: Event): void {
    this.addressEdited.emit();
    this.isEntered = false;
    this.isAnswerRefused.set(false);
    this.draft.set(this.field().nativeElement.value);
    this.suggester()?.type(FieldEdit.of(this.field().nativeElement, event));
    this.showCompletion();
  }

  protected endComposition(): void {
    const field: HTMLInputElement = this.field().nativeElement;
    this.suggester()?.endComposition(field.selectionStart === field.value.length);
    this.showCompletion();
  }

  protected pressFieldKey(event: KeyboardEvent): void {
    if (event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey)
      return;
    const step: number = event.key === Resources.downKey ? 1 : event.key === Resources.upKey ? -1 : 0;
    if (step !== 0 && this.isListShown()) {
      event.preventDefault();
      this.suggester()?.move(step);
    }
    else if (event.repeat)
      return;
    else if (event.key === Resources.enterKey)
      this.enter();
    else if (event.key === Resources.escapeKey)
      this.leaveField();
    else if ((event.key === Resources.tabKey || event.key === Resources.rightKey) && this.isCompletionSelected()) {
      event.preventDefault();
      this.acceptCompletion();
    }
  }

  protected choose(choice: CompletionChoice): void {
    const row: EntryRow | null = this.suggester()?.rowOf(choice) ?? null;
    if (!Object.isNull(row))
      this.take(row);
  }

  protected reloadOrStop(): void {
    if (!this.stopPage())
      this.reloadPage();
  }

  protected requestFind(): void {
    afterNextRender(() => this.findRequested.emit(), { injector: this.injector });
  }

  protected copyAddress(): void {
    this.run(this.clipboard.writeTextAsync(this.status().url)
      .then(isCopied => this.announcer.announce(isCopied ? Resources.addressCopied : Resources.addressNotCopied, AnnouncementPoliteness.Polite)));
  }

  protected openExternal(): void {
    this.run(Promise.resolve(this.openLink()?.(this.status().url)));
  }

  protected zoomIn(): void {
    this.run(this.controller().zoomInAsync());
  }

  protected zoomOut(): void {
    this.run(this.controller().zoomOutAsync());
  }

  private async keepPageAsync(): Promise<Bookmark | null> {
    const bookmark: Bookmark | null = await this.addBookmark()?.() ?? null;
    this.announcer.announce(Object.isNull(bookmark) ? Resources.bookmarkNotAdded : Resources.bookmarkAdded, AnnouncementPoliteness.Polite);
    return bookmark;
  }

  private enter(): void {
    const suggester: EntrySuggester | null = this.suggester();
    const row: EntryRow | undefined = this.isListShown() ? suggester?.rows()[suggester.active()] : undefined;
    const text: string = this.field().nativeElement.value;
    if (!Object.isUndefined(row))
      this.take(row);
    else if (!String.isNullOrEmpty(text.trim()))
      this.takeText(suggester?.destinationOf(text) ?? text, this.addressEntered);
  }

  private take(row: EntryRow): void {
    switch (row.kind) {
      case EntryRowKind.Address:
        this.takeText(row.value, this.addressEntered);
        break;
      case EntryRowKind.Search:
        this.takeText(row.value, this.searchEntered);
        break;
      case EntryRowKind.Tab:
        this.putBack();
        this.tabChosen.emit(row.value);
        this.conceal();
        break;
    }
  }

  private takeText(text: string, taken: OutputEmitterRef<string>): void {
    this.closeList();
    this.suggester()?.leave();
    this.isEntered = true;
    this.isAnswerRefused.set(false);
    this.draft.set(text);
    taken.emit(text);
    this.conceal();
  }

  // The first Escape closes the list, and the next puts back the page's address.
  private leaveField(): void {
    if (this.isListShown())
      this.dropList();
    else
      this.cancel();
  }

  // Closes the list, and leaves in the field only what the person typed.
  private dropList(): void {
    this.closeList();
    const suggester: EntrySuggester | null = this.suggester();
    if (Object.isNull(suggester))
      return;
    if (!Object.isNull(suggester.completion) && this.draft() === suggester.completion)
      this.show(suggester.text);
    suggester.close();
  }

  private showCompletion(): void {
    const suggester: EntrySuggester | null = this.suggester();
    const completion: string | null = suggester?.completion ?? null;
    if (Object.isNull(suggester) || Object.isNull(completion))
      return;
    const field: HTMLInputElement = this.field().nativeElement;
    field.value = completion;
    field.setSelectionRange(suggester.text.length, completion.length);
    this.draft.set(completion);
  }

  private isCompletionSelected(): boolean {
    const field: HTMLInputElement = this.field().nativeElement;
    const suggester: EntrySuggester | null = this.suggester();
    return !Object.isNull(suggester) && field.value === suggester.completion && field.selectionStart === suggester.text.length && field.selectionEnd === field.value.length;
  }

  private acceptCompletion(): void {
    const field: HTMLInputElement = this.field().nativeElement;
    this.suggester()?.accept();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  private openList(): void {
    const box: HTMLElement = this.addressBox().nativeElement;
    const overlay: AnchoredOverlay = new AnchoredOverlay(this.injector, Resources.overlayPaneClass);
    overlay.originLost.subscribe(() => this.dropList());
    this.overlay.set(overlay);
    this.listWidth.set(box.getBoundingClientRect().width);
    overlay.openTemplate(new TemplatePortal(this.suggestions(), this.viewContainer), box, new OverlayAnchoring(OverlaySide.below, OverlayAlignment.Start, 0, 0, false));
  }

  // Closed at once wherever the list ends, since the effect that follows its rows waits while Noldova Desktop hides the document, as when the
  // search opens in a new tab.
  private closeList(): void {
    untracked(this.overlay)?.dispose();
    this.overlay.set(null);
  }

  private cancel(): void {
    this.putBack();
    this.entryLeft.emit();
    this.controller().dismissAddress();
    this.conceal();
  }

  private announcePopup(was: PaneStatus, status: PaneStatus): void {
    if (!Object.isNull(status.popup) && status.popup.address !== was.popup?.address)
      this.announcer.announce(Resources.formatPopupBlocked(Resources.hostOf(status.url)), AnnouncementPoliteness.Polite);
  }

  // A load that leads to another address goes on for the person until that one's page, so neither its end nor the next start is said.
  private announceLoad(was: PaneStatus, status: PaneStatus, wasGoingOn: boolean, isGoingOn: boolean): void {
    const wasLoading: boolean = wasGoingOn || was.state === PaneState.Loading;
    if (isGoingOn)
      return;
    if (status.state === PaneState.Loading && !wasLoading) {
      this.standingStop = null;
      this.announcer.announce(Resources.loadStarted, AnnouncementPoliteness.Polite, { group: this.loadGroup });
    } else if ((status.state === PaneState.Loaded || status.state === PaneState.Empty) && wasLoading) {
      const message: string = !Object.isNull(this.standingStop) || wasGoingOn || status.state === PaneState.Empty ? Resources.loadStopped : Resources.formatLoaded(String.isNullOrEmpty(status.title) ? status.url : status.title);
      this.standingStop = null;
      this.announcer.announce(message, AnnouncementPoliteness.Polite, { group: this.loadGroup });
    }
  }

  private measure(): void {
    const rem: number = this.unit().nativeElement.getBoundingClientRect().width;
    const words: HTMLElement | undefined = this.words()?.nativeElement;
    const place: number = this.place().nativeElement.getBoundingClientRect().width;
    this.listWidth.set(this.addressBox().nativeElement.getBoundingClientRect().width);
    const width: number = this.host.getBoundingClientRect().width;
    const taken: number = this.taken().nativeElement.getBoundingClientRect().width;
    this.isBelowButtons.set(taken > 0 && width - taken < Resources.narrowToolbarWidth * rem);
    this.isNarrow.set(width < Resources.narrowToolbarWidth * rem);
    this.isCompact.set(!Object.isUndefined(words) && (this.isCompact() ? place - words.scrollWidth - Resources.securityGap * rem : place) < Resources.minimumFieldWidth * rem);
    // The field shows before the row is drawn as narrow, and while it takes the buttons' place, when there is nothing to measure.
    if (!this.isNarrow())
      this.moveButtons(0);
    else if (this.addressBox().nativeElement.getClientRects().length === 0)
      this.moveButtons(this.countLacking());
  }

  // The row's controls never shrink, so the ones that go into More are as many as its width lacks.
  private countLacking(): number {
    const row: HTMLElement = this.row().nativeElement;
    const { columnGap, paddingInlineStart, paddingInlineEnd }: CSSStyleDeclaration = getComputedStyle(row);
    const controls: readonly Element[] = [...row.children].filter(t => t.getClientRects().length > 0);
    const widths: readonly number[] = controls.map(t => t.getBoundingClientRect().width + parseFloat(getComputedStyle(t).marginInlineEnd));
    const step: number = this.reload().nativeElement.getBoundingClientRect().width + parseFloat(getComputedStyle(this.buttons().nativeElement).columnGap);
    const taken: number = widths.reduce((sum, t) => sum + t, 0) + parseFloat(columnGap) * (controls.length - 1) + parseFloat(paddingInlineStart) + parseFloat(paddingInlineEnd);
    const lacking: number = taken + step * this.movedCount() - row.getBoundingClientRect().width;
    return Math.min(Math.max(Math.ceil((lacking - Resources.widthTolerance) / step), 0), Resources.movableButtons);
  }

  // A button that goes while it has the focus leaves it to Reload beside it.
  private moveButtons(count: number): void {
    const going: readonly (ElementRef<HTMLElement> | undefined)[] = [this.forward(), this.back()].slice(0, count);
    if (going.some(t => !Object.isUndefined(t) && t.nativeElement === document.activeElement))
      this.reload().nativeElement.focus();
    this.movedCount.set(count);
  }

  private selectAddress(): void {
    const field: HTMLInputElement = this.field().nativeElement;
    field.focus();
    this.selectWhole(field);
  }

  // Backward, so a long address shows its start.
  private selectWhole(field: HTMLInputElement): void {
    field.setSelectionRange(0, field.value.length, Resources.backwardSelection);
    field.scrollLeft = 0;
  }

  private conceal(): void {
    if (!this.isRevealed())
      return;
    this.isEditing.set(false);
    this.isRevealed.set(false);
    // The page the person went to may have taken the focus by then.
    afterNextRender(() => {
      const focused: Element | null = this.host.ownerDocument.activeElement;
      if (Object.isNull(focused) || focused.contains(this.host) || this.host.contains(focused))
        this.moreButton().nativeElement.focus();
    }, { injector: this.injector });
  }

  private putBack(): void {
    this.restore();
    this.show(null);
  }

  // Written at once, since a key can read the field before the next render.
  private show(draft: string | null): void {
    this.draft.set(draft);
    this.field().nativeElement.value = this.address();
  }

  private restore(): void {
    this.closeList();
    this.suggester()?.leave();
    this.isEntered = false;
    this.isAnswerRefused.set(false);
    this.draft.set(null);
  }

  private run(answer: Promise<unknown>): void {
    answer.catch((error: unknown) => this.errors.handleError(error));
  }
}
