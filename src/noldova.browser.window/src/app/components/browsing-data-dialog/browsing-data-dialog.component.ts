/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, ErrorHandler, type Signal, type WritableSignal, computed, inject, input, linkedSignal, output, signal } from "@angular/core";
import { ButtonComponent, ButtonVariant, CheckboxComponent, DialogComponent, DialogDescriptionDirective, SelectComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { ClearingChoice } from "../../enums/clearing-choice.ts";
import { HistoryRange } from "../../enums/history-range.ts";
import type { DataClearing } from "../../services/data-clearing.ts";

// The person chooses what to clear. The window stays until all of it is cleared, and says what wasn't; when its tab closed meanwhile, a notification says it.
@Component({
  selector: "nol-browser-browsing-data-dialog",
  imports: [ButtonComponent, CheckboxComponent, DialogComponent, DialogDescriptionDirective, SelectComponent],
  templateUrl: "./browsing-data-dialog.component.html",
  styleUrl: "./browsing-data-dialog.component.css"
})
export class BrowsingDataDialogComponent {
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly history: ClearingChoice = ClearingChoice.History;
  protected readonly chosen: WritableSignal<readonly ClearingChoice[]> = linkedSignal(() => this.clearing().choices.filter(t => this.preset().includes(t)));
  protected readonly range: WritableSignal<HistoryRange> = signal(HistoryRange.All);
  protected readonly isClearing: WritableSignal<boolean> = signal(false);
  protected readonly problem: WritableSignal<string | null> = signal(null);
  protected readonly hasChosen: Signal<boolean> = computed(() => this.chosen().length > 0);

  public readonly clearing = input.required<DataClearing>();
  // What is chosen as the window opens.
  public readonly preset = input.required<readonly ClearingChoice[]>();
  public readonly ended = output<void>();

  protected choose(choice: ClearingChoice, isChosen: boolean): void {
    this.chosen.update(t => this.clearing().choices.filter(u => u === choice ? isChosen : t.includes(u)));
  }

  protected setRange(value: string): void {
    for (const range of Object.values(HistoryRange))
      if (range === value)
        this.range.set(range);
  }

  protected leave(): void {
    if (!this.isClearing())
      this.ended.emit();
  }

  protected clear(): void {
    this.isClearing.set(true);
    this.problem.set(null);
    this.clearAsync().catch((error: unknown) => this.errors.handleError(error)).finally(() => this.isClearing.set(false));
  }

  private async clearAsync(): Promise<void> {
    const clearing: DataClearing = this.clearing();
    const left: readonly ClearingChoice[] = await clearing.clearAsync(this.chosen(), this.range());
    if (this.destroyRef.destroyed)
      await clearing.sayNotClearedAsync(left);
    else if (left.length === 0)
      this.ended.emit();
    else {
      this.chosen.set(left);
      this.problem.set(Resources.formatNotAllCleared(left));
    }
  }
}
