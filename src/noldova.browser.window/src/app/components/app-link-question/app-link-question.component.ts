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
  // Whether the press on Open began before the row took presses.
  private isEarly: boolean = false;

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

  protected startPress(): void {
    this.isEarly = this.row()?.isSettled !== true;
  }

  // A held key repeats, and would press a button that took the focus meanwhile.
  protected startKey(event: KeyboardEvent): void {
    if (event.repeat)
      event.preventDefault();
    else
      this.startPress();
  }

  protected open(question: AppLinkQuestion): void {
    const isEarly: boolean = this.isEarly;
    this.isEarly = false;
    if (!isEarly)
      this.answer(question, true);
  }

  protected answer(question: AppLinkQuestion, isOpened: boolean): void {
    if (this.row()?.isSettled !== true)
      return;
    this.links().answerAsync(question, isOpened).catch((error: unknown) => this.failed.emit(error));
  }
}
