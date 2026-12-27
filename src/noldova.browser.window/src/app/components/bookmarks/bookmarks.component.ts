/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DialogRef } from "@angular/cdk/dialog";
import { Component, DestroyRef, ElementRef, ErrorHandler, Injector, type Signal, type Type, type WritableSignal, afterNextRender, computed, inject, input, signal, viewChild } from "@angular/core";
import type { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ClipboardWriter, ContextMenuTriggerDirective, DialogService, DragGesture, MenuComponent, MenuItemComponent,
  MenuTriggerDirective, OverlayAlignment, OverlaySide, PointerDrag, TextFieldBoxComponent, TextFieldComponent, ToolbarButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { DropSide } from "../../enums/drop-side.ts";
import { BookmarkDrop } from "../../models/bookmark-drop.ts";
import { BookmarkRow } from "../../models/bookmark-row.ts";
import type { Bookmarks } from "../../services/bookmarks.ts";
import { Pages } from "../../services/pages.ts";
import { BookmarkDialogComponent } from "../bookmark-dialog/bookmark-dialog.component.ts";
import { ClearDataDialogComponent } from "../clear-data-dialog/clear-data-dialog.component.ts";

@Component({
  selector: "nol-browser-bookmarks",
  imports: [ButtonComponent, ContextMenuTriggerDirective, MenuComponent, MenuItemComponent, MenuTriggerDirective, TextFieldBoxComponent, TextFieldComponent, ToolbarButtonComponent, TooltipDirective],
  templateUrl: "./bookmarks.component.html",
  styleUrl: "./bookmarks.component.css",
  host: { "class": "nol-browser-bookmarks" }
})
export class BookmarksComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly injector: Injector = inject(Injector);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly clipboard: ClipboardWriter = inject(ClipboardWriter);
  private readonly pages: Pages = Pages.of(inject<IWindowPartContext>(WindowPartTokens.context));
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("field", { read: ElementRef<HTMLInputElement> });
  private readonly list: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("list");
  private readonly expanded: WritableSignal<ReadonlySet<number>> = signal(new Set<number>());
  private readonly reached: WritableSignal<number | null> = signal(null);
  private readonly most: WritableSignal<number> = signal(Resources.shownBookmarks);
  private readonly all: Signal<readonly BookmarkRow[]> = computed(() => String.isNullOrEmpty(this.words()) ? BookmarkRow.list(this.bookmarks.tree(), this.bookmarks.images(), this.expanded())
    : BookmarkRow.search(this.bookmarks.tree(), this.bookmarks.images(), this.words()));
  private drag: PointerDrag | null = null;
  // Whether the pointer that was pressed last moved a bookmark, whose release then is no press on the row.
  private hasDragged: boolean = false;

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly sides: typeof DropSide = DropSide;
  protected readonly bookmarks: Bookmarks = this.pages.bookmarks;
  protected readonly words: WritableSignal<string> = signal("");
  protected readonly rows: Signal<readonly BookmarkRow[]> = computed(() => this.all().slice(0, this.most()));
  protected readonly hasMore: Signal<boolean> = computed(() => this.all().length > this.most());
  protected readonly moved: WritableSignal<Bookmark | null> = signal(null);
  protected readonly drop: WritableSignal<BookmarkDrop | null> = signal(null);
  // The rows are one Tab stop, at the row the person was at last, and the arrow keys move between them.
  protected readonly stop: Signal<BookmarkRow | undefined> = computed(() => this.rows().find(t => t.bookmark.id === this.reached()) ?? this.rows().at(0));

  public readonly instance = input.required<string>();
  public readonly title = input<string>("");

  public constructor() {
    this.destroyRef.onDestroy(() => this.endDrag());
  }

  protected search(): void {
    this.words.set(this.field().nativeElement.value.trim());
  }

  protected showMore(): void {
    this.most.update(t => t + Resources.shownBookmarks);
  }

  protected reach(row: BookmarkRow): void {
    this.reached.set(row.bookmark.id);
  }

  protected press(row: BookmarkRow, event: MouseEvent): void {
    if (this.hasDragged)
      return;
    this.focusRow(row.bookmark.id);
    this.act(row, event.ctrlKey || event.metaKey);
  }

  protected pressMiddle(row: BookmarkRow, event: MouseEvent): void {
    if (event.button === Resources.middleButton && !row.bookmark.isFolder)
      this.act(row, true);
  }

  protected pressKey(row: BookmarkRow, event: KeyboardEvent): void {
    // The row's button and menu take their own keys.
    if (event.defaultPrevented || event.target !== event.currentTarget)
      return;
    if (event.altKey)
      this.pressMoveKey(row, event);
    else if (event.key === Resources.enterKey || event.key === Resources.spaceKey)
      this.take(event, () => this.act(row, event.ctrlKey || event.metaKey));
    else if (Resources.removeKeys.includes(event.key))
      this.take(event, () => this.remove(row));
    else if (event.key === Resources.renameKey)
      this.take(event, () => this.edit(row));
    else if (event.key === Resources.rightKey)
      this.take(event, () => this.goIn(row));
    else if (event.key === Resources.leftKey)
      this.take(event, () => this.goOut(row));
    else if (event.key in Resources.rowSteps)
      this.take(event, () => this.step(row, Number(Resources.rowSteps[event.key])));
  }

  // The middle button would start to scroll the list.
  protected keepStill(event: MouseEvent): void {
    if (event.button === Resources.middleButton)
      event.preventDefault();
  }

  protected act(row: BookmarkRow, isBehind: boolean = false): void {
    const { id, url } = row.bookmark;
    if (Object.isNull(url))
      this.turn(id, row.isExpanded !== true);
    else
      this.run(this.pages.openLinkAsync(url, isBehind, true));
  }

  protected copy(url: string): void {
    this.run(this.clipboard.writeTextAsync(url)
      .then(isCopied => this.announcer.announce(isCopied ? Resources.addressCopied : Resources.addressNotCopied, AnnouncementPoliteness.Polite)));
  }

  protected pagesIn(row: BookmarkRow): readonly string[] {
    return this.bookmarks.tree().childrenOf(row.bookmark.id).map(t => t.url).filter(t => !Object.isNull(t));
  }

  protected openAll(row: BookmarkRow): void {
    const urls: readonly string[] = this.pagesIn(row);
    if (urls.length > Resources.unaskedBookmarks)
      this.ask(Resources.formatOpenAllTitle(urls.length), Resources.formatOpenAllDetail(row.name), Resources.openAll, false, () => this.openEach(urls));
    else
      this.openEach(urls);
  }

  protected edit(row: BookmarkRow): void {
    this.openDialog(row.bookmark, row.bookmark.folder);
  }

  protected mark(row: BookmarkRow): void {
    const { id, name, url, folder, isFavorite }: Bookmark = row.bookmark;
    this.run(this.bookmarks.editAsync(row.bookmark, name, url, folder, !isFavorite).then(() => this.keepFocus(id)));
  }

  protected addFolder(folder: number | null): void {
    this.openDialog(null, folder);
  }

  // A folder that isn't empty asks first.
  protected remove({ bookmark }: BookmarkRow): void {
    this.removeAsked(bookmark, this.bookmarks.tree().branchOf(bookmark).slice(1));
  }

  protected startDrag(row: BookmarkRow, press: PointerEvent): void {
    this.hasDragged = false;
    if (press.button !== 0 || press.pointerType === Resources.touchPointer || !String.isNullOrEmpty(this.words()) || !(press.currentTarget instanceof HTMLElement))
      return;
    this.endDrag();
    const drag: PointerDrag = new PointerDrag(press.currentTarget, press, event => {
      if (Object.isNull(this.moved())) {
        if (!DragGesture.hasStarted(press.clientX, press.clientY, event.clientX, event.clientY))
          return;
        this.hasDragged = true;
        this.moved.set(row.bookmark);
        drag.start();
      }
      this.drop.set(this.dropAt(row.bookmark, event.clientY));
    }, () => this.finishDrag(row), () => this.endDrag());
    this.drag = drag;
  }

  private take(event: KeyboardEvent, action: () => void): void {
    event.preventDefault();
    action();
  }

  private pressMoveKey(row: BookmarkRow, event: KeyboardEvent): void {
    const step: number = event.key === Resources.downKey ? 1 : event.key === Resources.upKey ? -1 : 0;
    if (step === 0 || !String.isNullOrEmpty(this.words()))
      return;
    this.take(event, () => {
      const place: number = row.position - 1 + step;
      if (place >= 0 && place < row.count)
        this.move(row.bookmark, row.bookmark.folder, place);
    });
  }

  private step(row: BookmarkRow, count: number): void {
    const rows: readonly BookmarkRow[] = this.rows();
    const next: number = Math.min(Math.max(rows.indexOf(row) + count, 0), rows.length - 1);
    rows.slice(next, next + 1).forEach(t => this.focusRow(t.bookmark.id));
  }

  // Opens a closed folder, and goes to the first row of an open one.
  private goIn(row: BookmarkRow): void {
    if (row.isExpanded === false)
      this.turn(row.bookmark.id, true);
    else if (row.isExpanded === true && this.bookmarks.tree().childrenOf(row.bookmark.id).length > 0)
      this.step(row, 1);
  }

  // Closes an open folder, and goes to the folder of any other row.
  private goOut(row: BookmarkRow): void {
    if (row.isExpanded === true)
      this.turn(row.bookmark.id, false);
    else if (row.level > 1 && !Object.isNull(row.bookmark.folder))
      this.focusRow(row.bookmark.folder);
  }

  private turn(id: number, isExpanded: boolean): void {
    this.expanded.update(t => new Set<number>(isExpanded ? [...t, id] : [...t].filter(u => u !== id)));
  }

  private openEach(urls: readonly string[]): void {
    this.run(Promise.all(urls.map(t => this.pages.openLinkAsync(t, true, true))));
  }

  private removeAsked(bookmark: Bookmark, inside: readonly Bookmark[]): void {
    const folders: number = inside.filter(t => t.isFolder).length;
    if (inside.length > 0)
      this.ask(Resources.removeFolderTitle, Resources.formatRemoveFolderDetail(bookmark.name, inside.length - folders, folders), Resources.remove, true, () => this.removeRow(bookmark, inside));
    else
      this.removeRow(bookmark, inside);
  }

  private removeRow(bookmark: Bookmark, inside: readonly Bookmark[]): void {
    const rows: readonly BookmarkRow[] = this.rows();
    const gone: ReadonlySet<number> = new Set<number>([bookmark, ...inside].map(t => t.id));
    const index: number = rows.findIndex(t => t.bookmark.id === bookmark.id);
    const next: BookmarkRow | undefined = rows.slice(index).find(t => !gone.has(t.bookmark.id)) ?? rows[index - 1];
    const confirmed: readonly number[] = inside.map(t => t.id);
    this.run(this.bookmarks.removeAsync(bookmark.id, confirmed).then(isRemoved => {
      const tree: BookmarkTree = this.bookmarks.tree();
      const kept: Bookmark | null = isRemoved || this.destroyRef.destroyed ? null : tree.find(bookmark.id);
      // Another window changed what lies in the folder after the person agreed, so they are asked about what lies in it now.
      if (!Object.isNull(kept) && !tree.holdsOnly(kept, confirmed))
        this.removeAsked(kept, tree.branchOf(kept).slice(1));
      else
        this.keepFocus(next?.bookmark.id);
    }));
  }

  private move(bookmark: Bookmark, folder: number | null, place: number): void {
    this.run(this.bookmarks.moveAsync(bookmark.id, folder, place).then(isMoved => {
      const name: string = Object.isNull(folder) ? Resources.bookmarksTitle : this.bookmarks.tree().find(folder)?.name ?? "";
      this.announcer.announce(isMoved ? Resources.formatBookmarkMoved(name) : Resources.bookmarkNotMoved, AnnouncementPoliteness.Polite);
      this.keepFocus(bookmark.id);
    }));
  }

  private dropAt(moved: Bookmark, y: number): BookmarkDrop | null {
    const rows: readonly BookmarkRow[] = this.rows();
    const box: DOMRect | undefined = this.list()?.nativeElement.getBoundingClientRect();
    const last: BookmarkRow | undefined = rows.at(-1);
    if (Object.isUndefined(box) || Object.isUndefined(last))
      return null;
    // All rows are of one height.
    const place: number = Math.max(0, (y - box.top) * rows.length / box.height);
    const row: BookmarkRow | undefined = rows[Math.floor(place)];
    return Object.isUndefined(row) ? BookmarkDrop.atEnd(this.bookmarks.tree(), moved, last) : BookmarkDrop.at(this.bookmarks.tree(), moved, row, place % 1);
  }

  private finishDrag(row: BookmarkRow): void {
    const drop: BookmarkDrop | null = this.drop();
    this.endDrag();
    if (!Object.isNull(drop))
      this.move(row.bookmark, drop.folder, drop.place);
  }

  private endDrag(): void {
    this.drag?.stop();
    this.drag = null;
    this.moved.set(null);
    this.drop.set(null);
  }

  private openDialog(bookmark: Bookmark | null, folder: number | null): void {
    const dialog = this.openOver(BookmarkDialogComponent, Resources.bookmarkInitialFocus);
    dialog.componentRef?.setInput("bookmarks", this.bookmarks);
    dialog.componentRef?.setInput("bookmark", bookmark);
    dialog.componentRef?.setInput("folder", folder);
    dialog.componentInstance?.answered.subscribe(saved => {
      dialog.close();
      if (!Object.isNull(saved))
        this.show(saved);
    });
  }

  private ask(title: string, detail: string, action: string, isDanger: boolean, answer: () => void): void {
    const dialog = this.openOver(ClearDataDialogComponent, Resources.clearDataInitialFocus);
    dialog.componentRef?.setInput("title", title);
    dialog.componentRef?.setInput("detail", detail);
    dialog.componentRef?.setInput("action", action);
    dialog.componentRef?.setInput("isDanger", isDanger);
    dialog.componentInstance?.answered.subscribe(isTaken => {
      dialog.close();
      if (isTaken)
        answer();
    });
  }

  private openOver<T>(component: Type<T>, focused: string): DialogRef<unknown, T> {
    const dialog: DialogRef<unknown, T> = this.dialogs.open(component, focused);
    const stop: () => void = this.destroyRef.onDestroy(() => dialog.close());
    dialog.closed.subscribe(() => stop());
    return dialog;
  }

  // Opens the folders the bookmark lies in, leaves a search that doesn't show it, and goes to its row.
  private show(id: number): void {
    const tree: BookmarkTree = this.bookmarks.tree();
    for (const folder of tree.bookmarks.filter(t => t.id !== id && tree.branchOf(t).some(u => u.id === id)))
      this.turn(folder.id, true);
    if (!Object.isNull(tree.find(id)) && !this.all().some(t => t.bookmark.id === id)) {
      this.field().nativeElement.value = "";
      this.search();
    }
    this.keepFocus(id);
  }

  private focusRow(id: number): void {
    this.reached.set(id);
    const row: HTMLElement | null = this.host.querySelector<HTMLElement>(Resources.formatBookmarkRowSelector(id));
    row?.focus();
    // A row that moved with the focus on it gets no new focus, which would scroll to it.
    row?.scrollIntoView({ block: "nearest" });
  }

  // A row that was moved, or removed, has lost the focus, which then goes to the row, or the closed folder it lies in, or the one beside it, or the search field.
  private keepFocus(id: number | undefined): void {
    if (this.destroyRef.destroyed)
      return;
    // The list may have to grow before the row can show.
    const place: number = this.placeOf(id);
    while (place >= this.most())
      this.showMore();
    afterNextRender(() => {
      const shown: BookmarkRow | undefined = this.rows()[this.placeOf(id)];
      if (Object.isUndefined(shown))
        this.field().nativeElement.focus();
      else
        this.focusRow(shown.bookmark.id);
    }, { injector: this.injector });
  }

  // Where the bookmark's row stands among all, or that of the closed folder it lies in; -1 for none.
  private placeOf(id: number | undefined): number {
    const tree: BookmarkTree = this.bookmarks.tree();
    return this.all().findLastIndex(t => tree.branchOf(t.bookmark).some(u => u.id === id));
  }

  private run(action: Promise<unknown>): void {
    action.catch((error: unknown) => this.errors.handleError(error));
  }
}
