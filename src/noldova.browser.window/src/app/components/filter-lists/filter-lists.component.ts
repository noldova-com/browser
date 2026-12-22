/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, type Signal } from "@angular/core";
import type { FilterLists } from "@noldova/browser.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ButtonComponent, ButtonVariant } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { FilterListUpdates } from "../../services/filter-list-updates.ts";

@Component({
  selector: "nol-browser-filter-lists",
  imports: [ButtonComponent],
  templateUrl: "./filter-lists.component.html",
  styleUrl: "./filter-lists.component.css"
})
export class FilterListsComponent {
  private readonly updates: FilterListUpdates = FilterListUpdates.of(inject(WindowPartTokens.context));

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly lists: Signal<FilterLists | null> = this.updates.lists;
  protected readonly when: Signal<string> = computed(() => {
    const updatedAt: number | null = this.lists()?.updatedAt ?? null;
    return Object.isNull(updatedAt) ? Resources.listsNeverUpdated : Resources.formatListsUpdated(updatedAt);
  });
  protected readonly failure: Signal<string | null> = computed(() => {
    const lists: FilterLists | null = this.lists();
    if (Object.isNull(lists) || lists.isUpdating)
      return null;
    if (!lists.hasFailed)
      return lists.lacksScriptlets ? Resources.scriptletsNotDownloaded : null;
    if (Object.isNull(lists.updatedAt))
      return Resources.listsNotDownloaded;
    return lists.lacksScriptlets ? Resources.listsAndScriptletsNotUpdated : Resources.listsNotUpdated;
  });

  public constructor() {
    void this.updates.readAsync();
  }

  protected update(): void {
    void this.updates.updateAsync();
  }
}
