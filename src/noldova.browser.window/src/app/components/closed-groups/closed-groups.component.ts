/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, Injector, type Signal, type WritableSignal, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from "@angular/core";
import { ButtonComponent, ButtonSize, ButtonVariant, type CompletionMatch, TextFieldBoxComponent, TextFieldComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { KeptGroupEntry } from "../../models/kept-group-entry.ts";
import type { NewPageEntry } from "../../models/new-page-entry.ts";
import { LabelMatches } from "../../services/label-matches.ts";
import { TextPartsComponent } from "../text-parts/text-parts.component.ts";

interface IShownGroup {
  readonly group: KeptGroupEntry;
  readonly isDeleted: boolean;
}

interface IGroupRow extends IShownGroup {
  readonly isOpen: boolean;
  // Unfolded by the person, not by what they search for.
  readonly isUnfolded: boolean;
  readonly date: string;
  readonly pages: readonly NewPageEntry[];
}

interface IDeletedGroup {
  readonly group: KeptGroupEntry;
  // Taken back, and shown from here until the list has it again.
  readonly isBack: boolean;
  // Whether the last change is over, so the lists alone say what became of the group.
  readonly isSettled: boolean;
}

// The groups the person closed, the last one first: a click on one looks inside, and its buttons open all of it or delete it.
@Component({
  selector: "nol-browser-closed-groups",
  imports: [ButtonComponent, TextFieldBoxComponent, TextFieldComponent, TextPartsComponent, TooltipDirective],
  templateUrl: "./closed-groups.component.html",
  styleUrl: "./closed-groups.component.css",
  host: { "class": "nol-browser-closed-groups" }
})
export class ClosedGroupsComponent {
  private static count: number = 0;
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("field", { read: ElementRef<HTMLInputElement> });
  private readonly unfolded: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  // Those the person folded again although the search found a tab in them.
  private readonly foldedFinds: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  // What the person deleted here, the last one at the end. The rows stay until they leave the page.
  private readonly deleted: WritableSignal<readonly IDeletedGroup[]> = signal([]);
  private readonly kept: Signal<ReadonlySet<string>> = computed(() => new Set<string>(this.groups().map(t => t.id)));
  // Those of them that can still come back, or whose change is on its way. One the person cleared since, or that came back in another window, is not among them.
  private readonly left: Signal<readonly IDeletedGroup[]> = computed(() => this.deleted().filter(({ group: { id }, isSettled }) => this.restorable().has(id) || this.kept().has(id) && !isSettled));
  // Every group that has a row while nobody searches.
  private readonly shown: Signal<readonly IShownGroup[]> = computed(() => {
    const own: readonly IDeletedGroup[] = this.left().filter(t => !t.isBack || !this.kept().has(t.group.id));
    const listed: readonly KeptGroupEntry[] = this.groups().filter(t => !own.some(u => u.group.id === t.id));
    return [...listed.map(t => ({ group: t, isDeleted: false })), ...own.map(t => ({ group: t.group, isDeleted: !t.isBack }))].sort((a, b) => b.group.keptAt - a.group.keptAt);
  });
  private readonly reached: WritableSignal<string | null> = signal(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly titleId: string = `${Resources.closedGroupsId}${ClosedGroupsComponent.count++}`;
  protected readonly typed: WritableSignal<string> = signal("");
  protected readonly words: Signal<string> = computed(() => this.typed().trim());
  protected readonly isSearchable: Signal<boolean> = computed(() => this.groups().length >= Resources.searchableGroups || this.typed() !== "");
  protected readonly rows: Signal<readonly IGroupRow[]> = computed(() => {
    const isSearching: boolean = this.words() !== "";
    return this.shown()
      .map(t => ({ ...t, found: isSearching ? t.group.pages.filter(u => !Object.isNull(this.matchOf(u.name))) : [] }))
      .filter(({ group, found }) => !isSearching || found.length > 0 || !Object.isNull(this.matchOf(group.name)))
      .map(({ group, isDeleted, found }) => {
        const isUnfolded: boolean = found.length === 0 && this.unfolded().has(group.id);
        return {
          group, isDeleted, isUnfolded, isOpen: isUnfolded || found.length > 0 && !this.foldedFinds().has(group.id),
          date: Resources.formatClosedDay(group.keptAt), pages: found.length > 0 ? found : group.pages
        };
      });
  });
  // Neither counts a deleted group, which only offers its Undo.
  protected readonly foundCount: Signal<number> = computed(() => this.rows().filter(t => !t.isDeleted).length);
  protected readonly count: Signal<number> = computed(() => this.shown().filter(t => !t.isDeleted).length);
  // One Tab stop for the names and pages, at the one the person was at last.
  protected readonly stop: Signal<string | undefined> = computed(() => {
    const keys: readonly string[] = this.rows().flatMap(t => ClosedGroupsComponent.keysOf(t));
    return keys.find(t => t === this.reached()) ?? keys.at(0);
  });

  public readonly groups = input.required<readonly KeptGroupEntry[]>();
  // The ids of the deleted groups that can still come back.
  public readonly restorable = input.required<ReadonlySet<string>>();
  // Each ends once the groups and the ids say what became of the group, also when it failed.
  public readonly remove = input.required<(id: string) => Promise<void>>();
  public readonly restore = input.required<(id: string) => Promise<void>>();
  public readonly opened = output<string>();
  public readonly pageOpened = output<string>();

  public constructor() {
    // Nothing of a group stays here longer than its row.
    effect(() => {
      const left: readonly IDeletedGroup[] = this.left();
      untracked(() => this.deleted.update(t => t.length === left.length ? t : left));
    });
  }

  private static keysOf({ group, isDeleted, isOpen, pages }: IGroupRow): readonly string[] {
    return [group.id, ...isOpen && !isDeleted ? pages.map(t => t.key) : []];
  }

  protected matchOf(text: string): CompletionMatch | null {
    return this.words() === "" ? null : LabelMatches.first(this.words(), text);
  }

  // Whether the row with the Tab stop is this one, so its buttons come right after it.
  protected isStop(row: IGroupRow): boolean {
    return ClosedGroupsComponent.keysOf(row).some(t => t === this.stop());
  }

  protected search(): void {
    this.typed.set(this.field().nativeElement.value);
    this.foldedFinds.set(new Set<string>());
  }

  protected reach(key: string): void {
    this.reached.set(key);
  }

  protected turn(row: IGroupRow, isOpen: boolean = !row.isOpen): void {
    const isFound: boolean = !row.isUnfolded && (row.isOpen || this.foldedFinds().has(row.group.id));
    const turned: WritableSignal<ReadonlySet<string>> = isFound ? this.foldedFinds : this.unfolded;
    const ids: Set<string> = new Set<string>(turned());
    if (isOpen === isFound)
      ids.delete(row.group.id);
    else
      ids.add(row.group.id);
    turned.set(ids);
  }

  protected deleteAsync(group: KeptGroupEntry): Promise<void> {
    return this.changeAsync(group, false, this.remove());
  }

  protected undoAsync(group: KeptGroupEntry): Promise<void> {
    return this.changeAsync(group, true, this.restore());
  }

  // The row changes at once, and shows what became of the group once the last change of it is over. An earlier one that ends late changes nothing.
  private async changeAsync(group: KeptGroupEntry, isBack: boolean, change: (id: string) => Promise<void>): Promise<void> {
    const marked: IDeletedGroup = { group, isBack, isSettled: false };
    this.deleted.update(t => [...t.filter(u => u.group.id !== group.id), marked]);
    this.focus(group.id);
    await change(group.id);
    const active: Element | null = this.host.ownerDocument.activeElement;
    const isFocused: boolean = active instanceof HTMLElement && this.host.contains(active) && active.dataset["key"] === group.id;
    if (this.deleted().some(t => t.group.id === group.id && t !== marked))
      return;
    this.deleted.update(t => t.map(u => u === marked ? { group, isBack: false, isSettled: true } : u));
    if (isFocused)
      this.focus(group.id);
  }

  protected press(event: KeyboardEvent): void {
    const last: IDeletedGroup | undefined = this.left().findLast(t => !t.isBack);
    if (event.key.toLowerCase() === Resources.undoKey && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && !Object.isUndefined(last)) {
      event.preventDefault();
      void this.undoAsync(last.group);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof HTMLElement))
      return;
    const stops: readonly HTMLElement[] = [...this.host.querySelectorAll<HTMLElement>(Resources.closedGroupStopSelector)];
    const key: string | undefined = event.target.dataset["key"];
    const index: number = stops.findIndex(t => t === event.target);
    const row: IGroupRow | undefined = this.rows().find(t => t.group.id === key || t.pages.some(u => u.key === key));
    if (index < 0 || Object.isUndefined(row))
      return;
    const isHead: boolean = row.group.id === key;
    const steps: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1, Home: -index, End: stops.length - 1 - index };
    if (event.key in steps)
      stops[index + Number(steps[event.key])]?.focus();
    else if (event.key === "ArrowRight" && isHead && !row.isDeleted)
      this.turn(row, true);
    else if (event.key === "ArrowLeft" && !row.isDeleted) {
      this.turn(row, false);
      this.focus(row.group.id);
    }
    else if (["Delete", "Backspace"].includes(event.key) && isHead && !row.isDeleted)
      void this.deleteAsync(row.group);
    else
      return;
    event.preventDefault();
  }

  // The row's name, or its Undo button while it is deleted. The first row when it is gone.
  private focus(id: string): void {
    afterNextRender(() => {
      const stops: readonly HTMLElement[] = [...this.host.querySelectorAll<HTMLElement>(Resources.closedGroupStopSelector)];
      (stops.find(t => t.dataset["key"] === id) ?? stops.at(0))?.focus();
    }, { injector: this.injector });
  }
}
