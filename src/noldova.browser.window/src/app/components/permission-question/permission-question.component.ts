/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, type Signal, computed, effect, inject, input, output, viewChild } from "@angular/core";
import { WebViewPermissionAnswer } from "@noldova/desktop.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ToolbarButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { PermissionQuestion } from "../../models/permission-question.ts";
import type { PagePermissions } from "../../services/page-permissions.ts";

// What a page asks the person for, above the page. The row comes in under the pointer, so no button takes a press until it has been in view for a moment.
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
  private shownAt: number | null = null;

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly answers: typeof WebViewPermissionAnswer = WebViewPermissionAnswer;
  protected readonly question: Signal<PermissionQuestion | null> = computed(() => this.permissions().question());
  protected readonly glyph: Signal<string> = computed(() => Resources.glyphOfPermissions(this.question()?.permissions ?? []));
  protected readonly message: Signal<string> = computed(() => {
    const question: PermissionQuestion | null = this.question();
    return Object.isNull(question) ? "" : Resources.formatPermissionQuestion(question.origin, question.permissions);
  });

  public readonly permissions = input.required<PagePermissions>();
  public readonly focusLeaving = output<void>();
  public readonly failed = output<unknown>();

  public constructor() {
    effect(onCleanup => {
      const question: PermissionQuestion | null = this.question();
      const row: HTMLElement | undefined = this.row()?.nativeElement;
      this.shownAt = null;
      if (Object.isNull(question) || Object.isUndefined(row))
        return;
      const watch: IntersectionObserver = new IntersectionObserver(entries => {
        const isShown: boolean = entries.at(-1)?.isIntersecting === true;
        this.shownAt = isShown ? this.shownAt ?? performance.now() : null;
      });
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
    if (Object.isNull(this.shownAt) || performance.now() - this.shownAt < Resources.questionSettleMilliseconds)
      return;
    this.permissions().answerAsync(question, answer).catch((error: unknown) => this.failed.emit(error));
  }
}
