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
import type { SecurityKeyRequest } from "../../models/security-key-request.ts";
import type { PageSecurityKeys } from "../../services/page-security-keys.ts";

// Says above the page that it waits for the person's security key, where the system says nothing, and lets the person choose one of the key's accounts.
@Component({
  selector: "nol-browser-security-key-notice",
  imports: [ButtonComponent, SettledPressDirective],
  templateUrl: "./security-key-notice.component.html",
  styleUrl: "./security-key-notice.component.css",
  host: { "class": "nol-browser-security-key-notice" }
})
export class SecurityKeyNoticeComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly announcer: Announcer = inject(Announcer);
  private readonly row: Signal<SettledPressDirective | undefined> = viewChild(SettledPressDirective);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly request: Signal<SecurityKeyRequest | null> = computed(() => this.keys().request());
  protected readonly message: Signal<string> = computed(() => {
    const request: SecurityKeyRequest | null = this.request();
    return Object.isNull(request) ? "" : Resources.formatSecurityKeyRequest(request.origin, request.frameOrigin, request.accounts.length > 0);
  });

  public readonly keys = input.required<PageSecurityKeys>();
  public readonly focusLeaving = output<void>();
  public readonly failed = output<unknown>();

  public constructor() {
    effect(() => {
      const message: string = this.message();
      if (!String.isNullOrEmpty(message))
        this.announcer.announce(message, AnnouncementPoliteness.Polite);
      else if (this.host.contains(document.activeElement))
        this.focusLeaving.emit();
    });
  }

  protected answer(request: SecurityKeyRequest, account: string | null): void {
    if (this.row()?.isSettled !== true)
      return;
    this.keys().answerAsync(request, account).catch((error: unknown) => this.failed.emit(error));
  }
}
