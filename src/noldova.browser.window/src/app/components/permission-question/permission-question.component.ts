/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DOCUMENT } from "@angular/common";
import { Component, DestroyRef, type EffectRef, ElementRef, EnvironmentInjector, type Signal, type WritableSignal, computed, effect, inject, input, output, signal, viewChild } from "@angular/core";
import { WebViewPermissionAnswer } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ToolbarButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { PermissionQuestion } from "../../models/permission-question.ts";
import type { PagePermissions } from "../../services/page-permissions.ts";

// What a page asks the person for, above the page. The row comes in under the pointer, so no button takes a press until it has been in view for a moment. That moment
// starts again each time the row comes into view, also with its tab, or with a window that was minimized or hidden.
@Component({
  selector: "nol-browser-permission-question",
  imports: [ButtonComponent, ToolbarButtonComponent],
  templateUrl: "./permission-question.component.html",
  styleUrl: "./permission-question.component.css",
  host: { "class": "nol-browser-permission-question" }
})
export class PermissionQuestionComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly announcer: Announcer = inject(Announcer);
  private readonly row: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("row");
  private readonly isTabShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly document: Document = inject(DOCUMENT);
  private readonly isWindowShown: WritableSignal<boolean> = signal(!this.document.hidden);
  private readonly isRowInView: WritableSignal<boolean> = signal(false);
  // The browser counts a row behind another tab as in view, since it only looks at where the row is.
  private readonly isInView: Signal<boolean> = computed(() => this.isRowInView() && this.isTabShown() && this.isWindowShown());
  private shownAt: number | null = null;

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly answers: typeof WebViewPermissionAnswer = WebViewPermissionAnswer;
  protected readonly question: Signal<PermissionQuestion | null> = computed(() => this.permissions().question());
  protected readonly message: Signal<string> = computed(() => {
    const question: PermissionQuestion | null = this.question();
    return Object.isNull(question) ? "" : Resources.formatPermissionQuestion(question.origin, question.permissions);
  });

  public readonly permissions = input.required<PagePermissions>();
  public readonly focusLeaving = output<void>();
  public readonly failed = output<unknown>();

  public constructor() {
    const look = (): void => this.isWindowShown.set(!this.document.hidden);
    this.document.addEventListener("visibilitychange", look);
    // The tab's change detection rests while the tab is hidden, and the component's own effects with it, so this one belongs to the window.
    // It runs before the component has its inputs, so it reads none.
    const settling: EffectRef = effect(() => { this.shownAt = this.isInView() ? performance.now() : null; },
      { injector: inject(EnvironmentInjector), manualCleanup: true });
    inject(DestroyRef).onDestroy(() => {
      settling.destroy();
      this.document.removeEventListener("visibilitychange", look);
    });
    effect(onCleanup => {
      const question: PermissionQuestion | null = this.question();
      const row: HTMLElement | undefined = this.row()?.nativeElement;
      this.isRowInView.set(false);
      if (Object.isNull(question) || Object.isUndefined(row))
        return;
      const watch: IntersectionObserver = new IntersectionObserver(entries => this.isRowInView.set(entries.at(-1)?.isIntersecting === true));
      watch.observe(row);
      onCleanup(() => watch.disconnect());
    });
    effect(() => {
      const message: string = this.message();
      if (!String.isNullOrEmpty(message))
        this.announcer.announce(message, AnnouncementPoliteness.Polite);
      else if (this.host.contains(document.activeElement))
        this.focusLeaving.emit();
    });
  }

  protected answer(question: PermissionQuestion, answer: WebViewPermissionAnswer): void {
    if (!this.isInView() || Object.isNull(this.shownAt) || performance.now() - this.shownAt < Resources.questionSettleMilliseconds)
      return;
    this.permissions().answerAsync(question, answer).catch((error: unknown) => this.failed.emit(error));
  }
}
