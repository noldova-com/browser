/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, Directive, type EffectRef, ElementRef, EnvironmentInjector, type Signal, type WritableSignal, computed, effect, inject, input, signal } from "@angular/core";
import { WindowPartTokens } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";

// A row that comes in under the pointer, so none of its buttons takes a press until it has been in view for a moment. That moment starts again each time the row comes into view,
// also with its tab, or with the app's window as it comes to the front, and each time the row shows something else.
@Directive({ selector: "[nolBrowserSettledPress]" })
export class SettledPressDirective {
  private readonly row: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly isTabShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly isWindowInFront: Signal<boolean> = inject(WindowPartTokens.windowInFront);
  private readonly isRowInView: WritableSignal<boolean> = signal(false);
  // The browser counts a row behind another tab as in view, since it only looks at where the row is.
  private readonly isInView: Signal<boolean> = computed(() => this.isRowInView() && this.isTabShown() && this.isWindowInFront());
  private shownAt: number | null = null;

  // What the row shows.
  public readonly shown = input.required<unknown>({ alias: "nolBrowserSettledPress" });

  public constructor() {
    // The tab's change detection rests while the tab is hidden, and the directive's own effects with it, so this one belongs to the window.
    // It runs before the directive has its input, so it reads none.
    const settling: EffectRef = effect(() => { this.shownAt = this.isInView() ? performance.now() : null; },
      { injector: inject(EnvironmentInjector), manualCleanup: true });
    inject(DestroyRef).onDestroy(() => settling.destroy());
    effect(onCleanup => {
      this.shown();
      this.isRowInView.set(false);
      const watch: IntersectionObserver = new IntersectionObserver(entries => this.isRowInView.set(entries.at(-1)?.isIntersecting === true));
      watch.observe(this.row);
      onCleanup(() => watch.disconnect());
    });
  }

  public get isSettled(): boolean {
    return this.isInView() && !Object.isNull(this.shownAt) && performance.now() - this.shownAt >= Resources.questionSettleMilliseconds;
  }
}
