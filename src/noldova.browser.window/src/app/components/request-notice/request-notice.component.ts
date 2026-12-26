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
import { PaneState } from "../../enums/pane-state.ts";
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
  private readonly isPdfHidden: WritableSignal<boolean> = signal(false);
  // Its text alone decides whether a notice is announced again.
  private readonly message: Signal<string | null> = computed(() => this.notice()?.message ?? null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  // A notice that says and offers the same stays the one it was. Any other is a new one with buttons of its own, so a press that began on one never counts on the next.
  protected readonly notice: Signal<RequestNotice | null> = computed(() => this.read(this.current()), {
    equal: (a, b) => a === b || (a !== null && b !== null && a.isSame(b))
  });
  protected readonly notices: Signal<readonly RequestNotice[]> = computed(() => {
    const notice = this.notice();
    return notice === null ? [] : [notice];
  });
  // The person can close a line that stays above the page: a file's, which may stop being true, a closed pop-up's, and the one about an address a page asked for.
  // An address they typed keeps its line until they change it.
  protected readonly canClose: Signal<boolean> = computed(() => this.isPageAddress() || Resources.closableRequests.some(t => t === this.current().refusedRequest));

  public readonly controller = input.required<PaneController>();
  public readonly browserName = input<string | null>(null);
  // An app that is a browser itself sends no page to another one.
  public readonly isBrowserApp = input<boolean>(false);
  public readonly isHeld = input<boolean>(false);
  // Whether an agent uses the tab, so Noldova Desktop shows no PDF in it.
  public readonly isAgents = input<boolean>(false);
  public readonly messageId = input<string | null>(null);
  public readonly focusLeaving = output<void>();
  public readonly externalOpened = output<string>();
  public readonly pdfAsked = output<void>();
  public readonly siteAllowed = output<string>();

  public constructor() {
    effect(onCleanup => {
      const controller = this.controller();
      this.follow(controller, controller.status);
      onCleanup(controller.onChange(t => this.follow(controller, t)));
    });
    effect(() => {
      const message = this.message();
      if (message !== null)
        this.announcer.announce(message, AnnouncementPoliteness.Polite);
    });
    let shown: RequestNotice | null = null;
    // The buttons of a notice go with it, and so would the focus one of them holds.
    effect(() => {
      const notice = this.notice();
      if (notice !== shown && this.host.contains(document.activeElement))
        this.focusLeaving.emit();
      shown = notice;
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

  protected close(notice: RequestNotice): void {
    if (notice !== this.notice())
      return;
    if (this.isPageAddress())
      this.controller().dismissAddress();
    else
      this.controller().dismissRequest();
  }

  // The press is for the notice the person saw, which another may have replaced before the window drew that one.
  protected act(notice: RequestNotice): void {
    if (notice !== this.notice())
      return;
    const request = this.current().refusedRequest;
    if (request === null)
      this.pdfAsked.emit();
    else if (request === RefusedRequest.PopupSite)
      this.siteAllowed.emit(notice.target);
    else
      this.externalOpened.emit(notice.target);
  }

  private read(status: PaneStatus): RequestNotice | null {
    if (status.refusedAddress !== null)
      return this.make(status, Resources.refusedAddressGlyph, Resources.formatRefusedAddress(status.refusedAddress, this.browserName(), status.refusedTarget), null);
    if (status.refusedRequest === RefusedRequest.PopupSite) {
      const origin: string = `${status.refusedTarget}`;
      return this.make(status, Resources.refusedRequestGlyphs[status.refusedRequest], Resources.formatRefusedPopupSite(origin, this.browserName(), this.isBrowserApp()),
        Resources.isPublicWebOrigin(origin) ? Resources.allowSite : null);
    }
    if (status.refusedRequest !== null)
      return this.make(status, Resources.refusedRequestGlyphs[status.refusedRequest], Resources.formatRefusedRequest(status.refusedRequest, this.browserName(), this.isHeld()),
        this.isBrowserApp() || Resources.settingRequests.includes(status.refusedRequest) ? null : Resources.openExternal);
    if (!this.isPdfHidden() || status.state !== PaneState.Loaded)
      return null;
    return this.isAgents() ? this.make(status, Resources.pdfGlyph, Resources.pdfWaiting, null) : this.make(status, Resources.pdfGlyph, Resources.pdfReady, Resources.showPdf);
  }

  private make(status: PaneStatus, glyph: string, message: string, action: string | null): RequestNotice {
    // An action that names no address of its own is for the page's, which the page can change without a load.
    return new RequestNotice(glyph, message, action, action === null ? "" : status.refusedTarget ?? status.url, this.controller());
  }

  private follow(controller: PaneController, status: PaneStatus): void {
    this.current.set(status);
    this.isPdfHidden.set(controller.isPdfHidden);
  }

  private isPageAddress(): boolean {
    return this.current().refusedAddress === AddressRefusal.LocalFromPage;
  }
}
