/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, type Signal, computed, effect, inject, input, output, viewChild } from "@angular/core";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { SettledPressDirective } from "../../directives/settled-press.directive.ts";
import type { AppLinkQuestion } from "../../models/app-link-question.ts";
import type { PageAppLinks } from "../../services/page-app-links.ts";

// Asks above the page whether its site may open another app.
@Component({
  selector: "nol-browser-app-link-question",
  imports: [ButtonComponent, SettledPressDirective],
  templateUrl: "./app-link-question.component.html",
  styleUrl: "./app-link-question.component.css",
  host: { "class": "nol-browser-app-link-question" }
})
export class AppLinkQuestionComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly announcer: Announcer = inject(Announcer);
  private readonly row: Signal<SettledPressDirective | undefined> = viewChild(SettledPressDirective);
  // The question whose Open a pointer or a key began to press before the row took presses.
  private earlyPointer: AppLinkQuestion | null = null;
  private earlyKey: AppLinkQuestion | null = null;

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  // Each question is drawn anew, so a press that began on one never counts on the next.
  protected readonly questions: Signal<readonly AppLinkQuestion[]> = computed(() => {
    const question: AppLinkQuestion | null = this.links().question();
    return Object.isNull(question) ? [] : [question];
  });

  public readonly links = input.required<PageAppLinks>();
  public readonly focusLeaving = output<void>();
  public readonly failed = output<unknown>();

  public constructor() {
    // The buttons of a question go with it, and so would the focus one of them holds.
    effect(() => {
      const question: AppLinkQuestion | null = this.links().question();
      if (this.host.contains(document.activeElement))
        this.focusLeaving.emit();
      if (!Object.isNull(question))
        this.announcer.announce(Resources.formatAppLinkQuestion(question.origin, question.app), AnnouncementPoliteness.Polite);
    });
  }

  protected startPress(question: AppLinkQuestion): void {
    this.earlyPointer = this.findEarly(question);
  }

  // A held key repeats, and would press a button that took the focus meanwhile. Another key, such as Shift, leaves a press that is under way as it began.
  protected startKey(question: AppLinkQuestion, event: KeyboardEvent): void {
    if (event.repeat)
      event.preventDefault();
    else if (event.key === Resources.enterKey || event.key === Resources.spaceKey)
      this.earlyKey = this.findEarly(question);
  }

  // A key let go of on another button presses nothing here.
  protected leaveKey(): void {
    this.earlyKey = null;
  }

  // A pointer's click counts its presses. A key's and a screen reader's don't, so a pointer's press that came to nothing doesn't count for them.
  protected open(question: AppLinkQuestion, event: MouseEvent): void {
    const early: AppLinkQuestion | null = event.detail > 0 ? this.earlyPointer : this.earlyKey;
    this.earlyKey = null;
    if (early !== question)
      this.answer(question, true);
  }

  protected answer(question: AppLinkQuestion, isOpened: boolean): void {
    if (this.row()?.isSettled !== true)
      return;
    this.links().answerAsync(question, isOpened).catch((error: unknown) => this.failed.emit(error));
  }

  private findEarly(question: AppLinkQuestion): AppLinkQuestion | null {
    return this.row()?.isSettled === true ? null : question;
  }
}
