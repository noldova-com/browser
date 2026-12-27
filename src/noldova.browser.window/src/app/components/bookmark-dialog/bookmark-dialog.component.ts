/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, ErrorHandler, type Signal, type WritableSignal, computed, inject, input, linkedSignal, output, signal, viewChild } from "@angular/core";
import type { Bookmark } from "@noldova/browser.protocol";
import { ButtonComponent, ButtonVariant, CheckboxComponent, DialogComponent, SelectComponent, type SelectOption, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { Bookmarks } from "../../services/bookmarks.ts";

// Edits a bookmark, or names a new folder when it's given none.
@Component({
  selector: "nol-browser-bookmark-dialog",
  imports: [ButtonComponent, CheckboxComponent, DialogComponent, SelectComponent, TextFieldComponent],
  templateUrl: "./bookmark-dialog.component.html",
  styleUrl: "./bookmark-dialog.component.css"
})
export class BookmarkDialogComponent {
  private static count: number = 0;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly nameField: Signal<ElementRef<HTMLInputElement>> = viewChild.required("nameField", { read: ElementRef<HTMLInputElement> });
  // A folder has no address.
  private readonly urlField: Signal<ElementRef<HTMLInputElement> | undefined> = viewChild("urlField", { read: ElementRef<HTMLInputElement> });
  private readonly saving: WritableSignal<boolean> = signal(false);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly nameId: string = `${Resources.bookmarkDialogId}${BookmarkDialogComponent.count++}`;
  protected readonly urlId: string = `${this.nameId}${Resources.bookmarkUrlId}`;
  protected readonly problemId: string = `${this.nameId}${Resources.bookmarkProblemId}`;
  protected readonly isPage: Signal<boolean> = computed(() => this.bookmark()?.isFolder === false);
  protected readonly title: Signal<string> = computed(() => Object.isNull(this.bookmark()) ? Resources.newFolder : this.isPage() ? Resources.editBookmark : Resources.editFolder);
  protected readonly name: WritableSignal<string> = linkedSignal(() => this.bookmark()?.name ?? "");
  protected readonly url: WritableSignal<string> = linkedSignal(() => this.bookmark()?.url ?? "");
  protected readonly isFavorite: WritableSignal<boolean> = linkedSignal(() => this.bookmark()?.isFavorite === true);
  protected readonly place: WritableSignal<string> = linkedSignal(() => String(this.folder() ?? Resources.topFolder));
  protected readonly folders: Signal<readonly SelectOption[]> = computed(() => this.bookmarks().foldersFor(this.bookmark()));
  protected readonly problem: WritableSignal<string | null> = signal(null);
  // A page without a name shows its address, and a folder has nothing else to show.
  protected readonly canSave: Signal<boolean> = computed(() => !this.saving() && (this.isPage() || !String.isNullOrWhitespace(this.name())));

  public readonly bookmarks = input.required<Bookmarks>();
  public readonly bookmark = input.required<Bookmark | null>();
  // The folder it lies in, or the one a new one goes into.
  public readonly folder = input.required<number | null>();
  // The bookmark that was saved, or null when the person left the dialog.
  public readonly answered = output<number | null>();

  protected readFields(): void {
    this.name.set(this.nameField().nativeElement.value);
    this.url.set(this.urlField()?.nativeElement.value ?? "");
  }

  protected pressEnter(event: Event): void {
    if (event instanceof KeyboardEvent && !event.isComposing)
      this.save();
  }

  protected save(): void {
    if (!this.canSave())
      return;
    this.problem.set(this.isPage() ? this.findProblem() : null);
    if (!Object.isNull(this.problem()))
      return;
    this.saving.set(true);
    this.saveAsync().then(t => {
      if (Object.isNull(t))
        this.problem.set(Resources.bookmarkNotSaved);
      else
        this.answered.emit(t);
    }).catch((error: unknown) => {
      this.problem.set(Resources.bookmarkNotSaved);
      this.errors.handleError(error);
    }).finally(() => this.saving.set(false));
  }

  // An address the person left alone isn't checked: the bookmark keeps the one another window gave it, and the old one may be another's by now.
  private findProblem(): string | null {
    const url: string = this.url().trim();
    if (url === this.bookmark()?.url)
      return null;
    if (!Resources.webSchemes.includes(URL.parse(url)?.protocol ?? ""))
      return Resources.bookmarkAddressNotWeb;
    const other: Bookmark | null = this.bookmarks().findPage(url);
    return Object.isNull(other) || other.id === this.bookmark()?.id ? null : Resources.bookmarkAddressTaken;
  }

  private async saveAsync(): Promise<number | null> {
    const bookmarks: Bookmarks = this.bookmarks();
    const bookmark: Bookmark | null = this.bookmark();
    const name: string = this.name().trim();
    const folder: number | null = this.place() === Resources.topFolder ? null : Number(this.place());
    if (Object.isNull(bookmark))
      return (await bookmarks.addFolderAsync(folder, name))?.id ?? null;
    return await bookmarks.editAsync(bookmark, name, bookmark.isFolder ? null : this.url().trim(), folder, this.isFavorite()) ? bookmark.id : null;
  }
}
