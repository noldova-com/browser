/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, ElementRef, ErrorHandler, Injector, type Signal, type WritableSignal, afterNextRender, computed, inject, input, output, signal, viewChild } from "@angular/core";
import { Bookmark } from "@noldova/browser.protocol";
import { ButtonComponent, ButtonVariant, CheckboxComponent, PopoverDirective, SelectComponent, type SelectOption, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { Bookmarks } from "../../services/bookmarks.ts";

// What the star opens: the bookmark's name and folder. The name is saved as the box closes, however it does.
@Component({
  selector: "nol-browser-bookmark-box",
  imports: [ButtonComponent, CheckboxComponent, SelectComponent, TextFieldComponent],
  templateUrl: "./bookmark-box.component.html",
  styleUrl: "./bookmark-box.component.css",
  hostDirectives: [{ directive: PopoverDirective, inputs: ["label"] }],
  host: { "class": "nol-browser-bookmark-box", "(mousedown)": "notePress()", "(focus)": "takeFocus()" }
})
export class BookmarkBoxComponent {
  private static count: number = 0;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly injector: Injector = inject(Injector);
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("field", { read: ElementRef<HTMLInputElement> });
  private isRemoved: boolean = false;
  private isPressed: boolean = false;
  private moving: Promise<unknown> = Promise.resolve();
  private marks: number = 0;
  // The choice the person just made, until the bookmark is saved with it.
  private readonly marked: WritableSignal<boolean | null> = signal(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly nameId: string = `${Resources.bookmarkBoxId}${BookmarkBoxComponent.count++}`;
  protected readonly folders: Signal<readonly SelectOption[]> = computed(() => this.bookmarks().foldersFor(this.bookmark()));
  protected readonly isFavorite: Signal<boolean> = computed(() => this.marked() ?? this.bookmark().isFavorite);
  protected readonly folder: Signal<string> = computed(() => String(this.bookmark().folder ?? Resources.topFolder));

  public readonly bookmarks = input.required<Bookmarks>();
  public readonly bookmark = input.required<Bookmark>();
  public readonly closed = output<void>();

  public constructor() {
    afterNextRender(() => this.focusName(), { injector: this.injector });
    inject(DestroyRef).onDestroy(() => this.saveName());
  }

  protected notePress(): void {
    this.isPressed = true;
  }

  // The popover gives the box the focus as it opens. A press on its words does so too, and there the engine drops the click on a checkbox's words while a name is selected.
  protected takeFocus(): void {
    if (!this.isPressed)
      this.focusName();
  }

  // The focus goes back to the star as the box closes, where the same press would open it again.
  protected pressEnter(event: Event): void {
    if (!(event instanceof KeyboardEvent) || event.isComposing)
      return;
    event.preventDefault();
    this.closed.emit();
  }

  protected move(folder: string): void {
    this.change(() => this.bookmarks().moveAsync(this.bookmark().id, folder === Resources.topFolder ? null : Number(folder)));
  }

  protected mark(isFavorite: boolean): void {
    const { id }: Bookmark = this.bookmark();
    const mark: number = ++this.marks;
    this.marked.set(isFavorite);
    this.change(async () => {
      try {
        await this.markAsync(this.bookmarks(), id, isFavorite);
      }
      finally {
        if (mark === this.marks)
          this.marked.set(null);
      }
    });
  }

  protected remove(): void {
    this.isRemoved = true;
    this.run(this.bookmarks().removeAsync(this.bookmark().id));
  }

  private focusName(): void {
    this.field().nativeElement.focus();
    this.field().nativeElement.select();
  }

  private saveName(): void {
    const { id, name } = this.bookmark();
    const typed: string = this.field().nativeElement.value.trim();
    if (!this.isRemoved && typed !== name.trim())
      this.run(this.saveNameAsync(this.bookmarks(), id, typed));
  }

  // A click always changes the choice, also when this window couldn't read the bookmarks since the one before it, so the bookmark is told as known with the other choice.
  private async markAsync(bookmarks: Bookmarks, id: number, isFavorite: boolean): Promise<void> {
    const kept: Bookmark | null = bookmarks.tree().find(id);
    if (Object.isNull(kept))
      return;
    const { name, url, folder }: Bookmark = kept;
    await bookmarks.editAsync(new Bookmark(id, folder, name, url, !isFavorite), name, url, folder, isFavorite);
  }

  // An edit carries the bookmark as this window knows it, so each change waits for the one before it.
  private change(action: () => Promise<unknown>): void {
    this.moving = this.moving.then(action).catch((error: unknown) => this.errors.handleError(error));
  }

  private async saveNameAsync(bookmarks: Bookmarks, id: number, name: string): Promise<void> {
    await this.moving;
    // A bookmark that is gone has nothing to save.
    const kept: Bookmark | null = bookmarks.tree().find(id);
    if (!Object.isNull(kept))
      await bookmarks.editAsync(kept, name, kept.url, kept.folder, kept.isFavorite);
  }

  private run(action: Promise<unknown>): void {
    action.catch((error: unknown) => this.errors.handleError(error));
  }
}
