/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, type Signal, type WritableSignal, computed, inject, input, output, signal } from "@angular/core";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { KeptGroupEntry } from "../../models/kept-group-entry.ts";
import type { NewPageEntry } from "../../models/new-page-entry.ts";
import { ClosedGroupsComponent } from "../closed-groups/closed-groups.component.ts";

// What a new tab of the person's own shows until it has an address. It is part of the app's window, so no agent reads it and it asks no site for anything.
@Component({
  selector: "nol-browser-new-page",
  imports: [ClosedGroupsComponent, TooltipDirective],
  templateUrl: "./new-page.component.html",
  styleUrl: "./new-page.component.css",
  host: { "class": "nol-browser-new-page" }
})
export class NewPageComponent {
  private static count: number = 0;
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly reached: WritableSignal<string | null> = signal(null);
  private readonly reachedClosed: WritableSignal<string | null> = signal(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly favoritesId: string = `${Resources.newPageId}${NewPageComponent.count++}`;
  protected readonly closedId: string = `${this.favoritesId}${Resources.closedPagesId}`;
  // Each section is one Tab stop, at the entry the person was at last, and the arrow keys move inside it.
  protected readonly favoriteStop: Signal<NewPageEntry | undefined> = computed(() => this.favorites().find(t => t.key === this.reached()) ?? this.favorites().at(0));
  protected readonly closedStop: Signal<NewPageEntry | undefined> = computed(() => this.closed().find(t => t.key === this.reachedClosed()) ?? this.closed().at(0));

  public readonly favorites = input.required<readonly NewPageEntry[]>();
  public readonly closed = input.required<readonly NewPageEntry[]>();
  public readonly groups = input.required<readonly KeptGroupEntry[]>();
  public readonly restorable = input.required<ReadonlySet<string>>();
  public readonly deleteGroup = input.required<(id: string) => Promise<void>>();
  public readonly restoreGroup = input.required<(id: string) => Promise<void>>();
  public readonly groupOpened = output<string>();
  public readonly groupPageOpened = output<string>();
  public readonly opened = output<NewPageEntry>();
  public readonly openedBehind = output<NewPageEntry>();
  public readonly reopened = output<NewPageEntry>();

  protected reach(entry: NewPageEntry): void {
    this.reached.set(entry.key);
  }

  protected reachClosed(entry: NewPageEntry): void {
    this.reachedClosed.set(entry.key);
  }

  protected press(entry: NewPageEntry, event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey)
      this.openedBehind.emit(entry);
    else
      this.opened.emit(entry);
  }

  protected pressMiddle(entry: NewPageEntry, event: MouseEvent): void {
    if (event.button === Resources.middleButton)
      this.openedBehind.emit(entry);
  }

  // The middle button would start to scroll the page.
  protected keepStill(event: MouseEvent): void {
    if (event.button === Resources.middleButton)
      event.preventDefault();
  }

  protected step(event: KeyboardEvent): void {
    const buttons: readonly HTMLElement[] = [...this.host.querySelectorAll<HTMLElement>(Resources.newPageButtonSelector)]
      .filter(t => event.currentTarget instanceof HTMLElement && event.currentTarget.contains(t));
    const index: number = buttons.findIndex(t => t === event.target);
    const top: number | undefined = buttons.at(0)?.offsetTop;
    const columns: number = buttons.filter(t => t.offsetTop === top).length;
    const steps: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns, Home: -index, End: buttons.length - 1 - index };
    if (!(event.key in steps) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    event.preventDefault();
    buttons[index + Number(steps[event.key])]?.focus();
  }
}
