/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, computed, input } from "@angular/core";
import type { CompletionMatch } from "@noldova/ui.components.angular";

// A name with the letters the person searches for in bold.
@Component({
  selector: "nol-browser-text-parts",
  templateUrl: "./text-parts.component.html",
  styleUrl: "./text-parts.component.css"
})
export class TextPartsComponent {
  protected readonly before: Signal<string> = computed(() => this.text().slice(0, this.match()?.start));
  protected readonly found: Signal<string> = computed(() => this.text().slice(this.match()?.start ?? this.text().length, this.match()?.end));
  protected readonly after: Signal<string> = computed(() => this.text().slice(this.match()?.end ?? this.text().length));

  public readonly text = input.required<string>();
  public readonly match = input<CompletionMatch | null>(null);
}
