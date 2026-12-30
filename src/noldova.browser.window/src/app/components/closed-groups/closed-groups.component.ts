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

interface IGroupRow {
  readonly group: KeptGroupEntry;
  readonly isDeleted: boolean;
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
  private readonly reached: WritableSignal<string | null> = signal(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly titleId: string = `${Resources.closedGroupsId}${ClosedGroupsComponent.count++}`;
  protected readonly typed: WritableSignal<string> = signal("");
  protected readonly words: Signal<string> = computed(() => this.typed().trim());
  protected readonly isSearchable: Signal<boolean> = computed(() => this.groups().length >= Resources.searchableGroups || this.typed() !== "");
  protected readonly rows: Signal<readonly IGroupRow[]> = computed(() => {
    const deleted: ReadonlyMap<string, IDeletedGroup> = new Map<string, IDeletedGroup>(this.deleted().map(t => [t.group.id, t]));
    const shown: readonly KeptGroupEntry[] = [...this.groups().filter(t => !deleted.has(t.id)), ...[...deleted.values()].map(t => t.group)];
    const isSearching: boolean = this.words() !== "";
    return [...shown].sort((a, b) => b.keptAt - a.keptAt)
      .map(t => ({ group: t, found: isSearching ? t.pages.filter(u => !Object.isNull(this.matchOf(u.name))) : [] }))
      .filter(({ group, found }) => !isSearching || found.length > 0 || !Object.isNull(this.matchOf(group.name)))
      .map(({ group, found }) => {
        const isUnfolded: boolean = found.length === 0 && this.unfolded().has(group.id);
        return {
          group, isDeleted: deleted.get(group.id)?.isBack === false, isUnfolded, isOpen: isUnfolded || found.length > 0 && !this.foldedFinds().has(group.id),
          date: Resources.formatClosedDay(group.keptAt), pages: found.length > 0 ? found : group.pages
        };
      });
  });
  // One Tab stop for the names and pages, at the one the person was at last.
  protected readonly stop: Signal<string | undefined> = computed(() => {
    const keys: readonly string[] = this.rows().flatMap(t => ClosedGroupsComponent.keysOf(t));
    return keys.find(t => t === this.reached()) ?? keys.at(0);
  });

  public readonly groups = input.required<readonly KeptGroupEntry[]>();
  // Each answers whether it is done.
  public readonly remove = input.required<(id: string) => Promise<boolean>>();
  public readonly restore = input.required<(id: string) => Promise<boolean>>();
  public readonly opened = output<string>();
  public readonly pageOpened = output<string>();

  public constructor() {
    effect(() => {
      const kept: ReadonlySet<string> = new Set<string>(this.groups().map(t => t.id));
      untracked(() => this.deleted.update(t => t.filter(u => !u.isBack || !kept.has(u.group.id))));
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

  // The row changes at once, and back when it could not be done.
  protected async deleteAsync(group: KeptGroupEntry): Promise<void> {
    this.mark(group, false);
    this.focus(group.id);
    if (!await this.remove()(group.id))
      this.deleted.update(t => t.filter(u => u.group.id !== group.id));
  }

  protected async undoAsync(group: KeptGroupEntry): Promise<void> {
    this.mark(group, true);
    this.focus(group.id);
    if (!await this.restore()(group.id))
      this.mark(group, false);
  }

  protected press(event: KeyboardEvent): void {
    const last: IDeletedGroup | undefined = this.deleted().findLast(t => !t.isBack);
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

  private mark(group: KeptGroupEntry, isBack: boolean): void {
    this.deleted.update(t => [...t.filter(u => u.group.id !== group.id), { group, isBack }]);
  }

  // The row's name, or its Undo button while it is deleted.
  private focus(id: string): void {
    afterNextRender(() => [...this.host.querySelectorAll<HTMLElement>(Resources.closedGroupStopSelector)].find(t => t.dataset["key"] === id)?.focus(), { injector: this.injector });
  }
}
