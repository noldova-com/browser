/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, type Signal, type WritableSignal, computed, effect, inject, input, output, signal, untracked } from "@angular/core";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ToolbarButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { AddressRefusal } from "../../enums/address-refusal.ts";
import { RefusedRequest } from "../../enums/refused-request.ts";
import { PaneStatus } from "../../models/pane-status.ts";
import { RequestNotice } from "../../models/request-notice.ts";
import type { PaneController } from "../../services/pane-controller.ts";

@Component({
  selector: "nol-browser-request-notice",
  imports: [ButtonComponent, ToolbarButtonComponent],
  templateUrl: "./request-notice.component.html",
  styleUrl: "./request-notice.component.css",
  host: {
    "class": "nol-browser-request-notice"
  }
})
export class RequestNoticeComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly announcer: Announcer = inject(Announcer);
  private readonly current: WritableSignal<PaneStatus> = signal(PaneStatus.unavailable);
  // Each status change makes a new notice, so its text alone decides whether it is announced again.
  private readonly message: Signal<string | null> = computed(() => this.notice()?.message ?? null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly notice: Signal<RequestNotice | null> = computed(() => {
    const status = this.current();
    if (status.refusedAddress !== null)
      return new RequestNotice(Resources.refusedAddressGlyph, Resources.formatRefusedAddress(status.refusedAddress, this.browserName(), status.refusedTarget), null);
    return status.refusedRequest === null
      ? null
      : new RequestNotice(Resources.refusedRequestGlyphs[status.refusedRequest], Resources.formatRefusedRequest(status.refusedRequest, this.browserName(), this.isHeld()),
        Resources.settingRequests.includes(status.refusedRequest) ? null : this.externalTitle());
  });
  // The person can close a line that stays above the page: a file's, which may stop being true, and the one about an address a page asked for.
  // An address they typed keeps its line until they change it.
  protected readonly canClose: Signal<boolean> = computed(() => this.isPageAddress() || Resources.fileRequests.some(t => t === this.current().refusedRequest));

  public readonly controller = input.required<PaneController>();
  public readonly browserName = input<string | null>(null);
  public readonly externalTitle = input<string>(Resources.openExternal);
  public readonly isHeld = input<boolean>(false);
  public readonly messageId = input<string | null>(null);
  public readonly focusLeaving = output<void>();
  public readonly externalOpened = output<string>();

  public constructor() {
    effect(onCleanup => {
      const controller = this.controller();
      this.current.set(controller.status);
      onCleanup(controller.onChange(t => this.current.set(t)));
    });
    effect(() => {
      const message = this.message();
      if (message !== null)
        this.announcer.announce(message, AnnouncementPoliteness.Polite);
      else if (this.host.contains(document.activeElement))
        this.focusLeaving.emit();
    });
    let held: PaneController | null = null;
    // Once no agent uses the tab, the person can give the page the file.
    effect(() => {
      const controller = this.controller();
      const isHeld = this.isHeld();
      if (held === controller && !isHeld && controller.status.refusedRequest === RefusedRequest.FileChooser)
        untracked(() => controller.dismissRequest());
      held = isHeld ? controller : null;
    });
  }

  protected close(): void {
    if (this.isPageAddress())
      this.controller().dismissAddress();
    else
      this.controller().dismissRequest();
  }

  protected act(): void {
    const status = this.current();
    this.externalOpened.emit(status.refusedTarget ?? status.url);
  }

  private isPageAddress(): boolean {
    return this.current().refusedAddress === AddressRefusal.LocalFromPage;
  }
}
