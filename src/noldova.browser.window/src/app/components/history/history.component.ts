/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, ElementRef, ErrorHandler, Injector, type Signal, type WritableSignal, afterNextRender, computed, inject, input, signal, viewChild } from "@angular/core";
import { type IWindowPartContext, TimeFormatService, WindowPartTokens } from "@noldova/desktop.window";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ClipboardWriter, ContextMenuTriggerDirective, DialogService, MenuComponent, MenuItemComponent, OverlaySide,
  TextFieldBoxComponent, TextFieldComponent, ToolbarButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { ClearingChoice } from "../../enums/clearing-choice.ts";
import type { HistoryDay } from "../../models/history-day.ts";
import type { HistoryEntry } from "../../models/history-entry.ts";
import { DataClearing } from "../../services/data-clearing.ts";
import { HistoryList } from "../../services/history-list.ts";
import { Pages } from "../../services/pages.ts";
import { ClearDataDialogComponent } from "../clear-data-dialog/clear-data-dialog.component.ts";

@Component({
  selector: "nol-browser-history",
  imports: [ButtonComponent, ContextMenuTriggerDirective, MenuComponent, MenuItemComponent, TextFieldBoxComponent, TextFieldComponent, ToolbarButtonComponent, TooltipDirective],
  templateUrl: "./history.component.html",
  styleUrl: "./history.component.css",
  host: { "class": "nol-browser-history" }
})
export class HistoryComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly injector: Injector = inject(Injector);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly clipboard: ClipboardWriter = inject(ClipboardWriter);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly pages: Pages = Pages.of(this.context);
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("field", { read: ElementRef<HTMLInputElement> });
  private readonly reached: WritableSignal<number | null> = signal(null);
  private readonly entries: Signal<readonly HistoryEntry[]> = computed(() => this.list.days().flatMap(t => t.entries));

  protected readonly resources: typeof Resources = Resources;
  protected readonly noHistory: string = this.context.isBrowserApp ? Resources.noHistoryInBrowserApp : Resources.noHistory;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly times: TimeFormatService = inject(TimeFormatService);
  protected readonly list: HistoryList = new HistoryList(this.context);
  // The rows are one Tab stop, at the row the person was at last, and the arrow keys move between them.
  protected readonly stop: Signal<HistoryEntry | undefined> = computed(() => this.entries().find(t => t.id === this.reached()) ?? this.entries().at(0));

  public readonly instance = input.required<string>();
  public readonly title = input<string>("");

  public constructor() {
    this.destroyRef.onDestroy(() => this.list.close());
  }

  protected nameOf(day: HistoryDay): string {
    if (day.start === this.list.today())
      return Resources.today;
    return day.start === this.list.yesterday() ? Resources.yesterday : this.times.date(day.start);
  }

  protected search(): void {
    this.list.search(this.field().nativeElement.value);
  }

  protected reach(entry: HistoryEntry): void {
    this.reached.set(entry.id);
  }

  protected press(entry: HistoryEntry, event: MouseEvent): void {
    this.open(entry, event.ctrlKey || event.metaKey);
  }

  protected pressMiddle(entry: HistoryEntry, event: MouseEvent): void {
    if (event.button === Resources.middleButton)
      this.open(entry, true);
  }

  // The middle button would start to scroll the list.
  protected keepStill(event: MouseEvent): void {
    if (event.button === Resources.middleButton)
      event.preventDefault();
  }

  protected open(entry: HistoryEntry, isBehind: boolean = false): void {
    this.run(this.pages.openLinkAsync(entry.url, isBehind, true));
  }

  protected pressKey(entry: HistoryEntry, event: KeyboardEvent): void {
    const index: number = this.entries().findIndex(t => t.id === entry.id);
    if (Resources.removeKeys.includes(event.key)) {
      event.preventDefault();
      this.remove(entry);
    }
    else if (event.key in Resources.rowSteps) {
      event.preventDefault();
      const next: number = Math.min(Math.max(index + Number(Resources.rowSteps[event.key]), 0), this.entries().length - 1);
      this.entries().slice(next, next + 1).forEach(t => this.focusRow(t));
    }
  }

  protected remove(entry: HistoryEntry): void {
    const index: number = this.entries().findIndex(t => t.id === entry.id);
    const next: HistoryEntry | undefined = this.entries()[index + 1] ?? this.entries()[index - 1];
    this.run(this.list.removeAsync(entry.id).then(() => this.keepFocus(next)));
  }

  protected removeSite(entry: HistoryEntry): void {
    this.run(this.list.removeSiteAsync(entry.host).then(() => this.keepFocus()));
  }

  protected copy(entry: HistoryEntry): void {
    this.run(this.clipboard.writeTextAsync(entry.url)
      .then(isCopied => this.announcer.announce(isCopied ? Resources.addressCopied : Resources.addressNotCopied, AnnouncementPoliteness.Polite)));
  }

  protected clear(): void {
    const dialog = this.dialogs.open(ClearDataDialogComponent, Resources.clearDataInitialFocus);
    dialog.componentRef?.setInput("title", Resources.clearHistoryTitle);
    dialog.componentRef?.setInput("detail", Resources.clearHistoryDetail);
    const stop: () => void = this.destroyRef.onDestroy(() => dialog.close());
    dialog.closed.subscribe(() => stop());
    dialog.componentInstance?.answered.subscribe(isCleared => {
      dialog.close();
      if (isCleared)
        this.run(this.clearAsync());
    });
  }

  protected showMore(): void {
    this.run(this.list.showMoreAsync());
  }

  protected openSettings(): void {
    this.run(this.context.runCommandAsync(Resources.openSettingsCommand, { [Resources.settingsPageArgument]: Resources.browserSettingsPage }));
  }

  // A page that closed meanwhile can't say that the clearing failed, so a notification does. When its window closed too, the runtime posts that by itself.
  private async clearAsync(): Promise<void> {
    try {
      await this.list.clearAsync();
      this.keepFocus();
    }
    catch (error) {
      if (!this.destroyRef.destroyed)
        throw error;
      this.context.log(Resources.formatNotCleared(ClearingChoice.History, error));
      await new DataClearing(this.context, Resources.linkProfile).sayNotClearedAsync([ClearingChoice.History]);
    }
  }

  private focusRow(entry: HistoryEntry): void {
    this.reach(entry);
    this.host.querySelector<HTMLElement>(Resources.formatHistoryRowSelector(entry.id))?.focus();
  }

  // The focused row may go with what was removed, and the one beside it then has the focus, or the search field.
  private keepFocus(next?: HistoryEntry): void {
    if (this.destroyRef.destroyed)
      return;
    afterNextRender(() => {
      if (this.host.ownerDocument.activeElement !== this.host.ownerDocument.body)
        return;
      if (Object.isUndefined(next))
        this.field().nativeElement.focus();
      else
        this.focusRow(next);
    }, { injector: this.injector });
  }

  private run(action: Promise<unknown>): void {
    action.catch((error: unknown) => this.errors.handleError(error));
  }
}
