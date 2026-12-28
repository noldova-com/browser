/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ElementRef, ErrorHandler, type Signal, type WritableSignal, computed, effect, inject, input, output, signal, viewChild } from "@angular/core";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ClipboardWriter, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { PageStateAction } from "../../enums/page-state-action.ts";
import { PaneState } from "../../enums/pane-state.ts";
import type { PageStateText } from "../../models/page-state-text.ts";
import { PaneStatus } from "../../models/pane-status.ts";
import type { RefusedPage } from "../../models/refused-page.ts";
import type { PaneController } from "../../services/pane-controller.ts";

@Component({
  selector: "nol-browser-page-state",
  imports: [ButtonComponent, TooltipDirective],
  templateUrl: "./page-state.component.html",
  styleUrl: "./page-state.component.css",
  host: {
    "class": "nol-browser-page-state"
  }
})
export class PageStateComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly closeButton: Signal<ElementRef<HTMLElement> | undefined> = viewChild("close", { read: ElementRef<HTMLElement> });
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly clipboard: ClipboardWriter = inject(ClipboardWriter);
  private readonly current: WritableSignal<PaneStatus> = signal(PaneStatus.unavailable);
  private readonly heading: Signal<string> = computed(() => this.text().heading);

  protected readonly primary: ButtonVariant = ButtonVariant.Primary;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly status: Signal<PaneStatus> = this.current.asReadonly();
  protected readonly text: Signal<PageStateText> = computed(() => {
    const refusal: RefusedPage | null = this.refusal();
    if (this.isElsewhere())
      return Resources.elsewherePage;
    if (this.isForgotten())
      return Resources.formatForgottenPage(this.browserName());
    return refusal === null ? Resources.formatPageStateText(this.status(), this.browserName(), this.agentName(), this.isBrowserApp(), this.appName(), this.platform())
      : Resources.formatRefusalText(refusal);
  });
  protected readonly actions: Signal<readonly Exclude<PageStateAction,
    typeof PageStateAction.Close | typeof PageStateAction.AllowSite | typeof PageStateAction.NotNow>[]> = computed(() => {
    const status = this.status();
    switch (status.state) {
      case PaneState.Failed:
        if (status.failureReason === Resources.closedFile && URL.parse(status.url)?.protocol === Resources.fileProtocol)
          return [PageStateAction.ChooseFile];
        return [PageStateAction.TryAgain, PageStateAction.CopyAddress];
      case PaneState.Refused:
        if (status.isWaiting)
          return [PageStateAction.Reload];
        return status.canGoBack ? [PageStateAction.Back] : [];
      case PaneState.Crashed:
        return [PageStateAction.Reload];
      default:
        return [];
    }
  });
  protected readonly labels: Readonly<Record<PageStateAction, string>> = Resources.pageStateActions;
  protected readonly action: typeof PageStateAction = PageStateAction;

  public readonly controller = input<PaneController | null>(null);
  public readonly isForgotten = input<boolean>(false);
  public readonly isElsewhere = input<boolean>(false);
  public readonly refusal = input<RefusedPage | null>(null);
  public readonly headingId = input<string | null>(null);
  public readonly browserName = input<string | null>(null);
  // The agent that acts in the person's shared tab, which keeps the tab to the workspace's sites, or null.
  public readonly agentName = input<string | null>(null);
  // Whether the app is a browser itself, whose person never meets a workspace.
  public readonly isBrowserApp = input<boolean>(false);
  // The app's own name, or null while it is unknown, and the computer's platform.
  public readonly appName = input<string | null>(null);
  public readonly platform = input<string | null>(null);
  public readonly focusLeaving = output<void>();
  public readonly chooseFile = output<void>();
  public readonly closed = output<void>();
  public readonly refusalAnswered = output<string | null>();

  public constructor() {
    effect(onCleanup => {
      const controller = this.controller();
      this.current.set(controller === null ? PaneStatus.unavailable : controller.status);
      if (controller !== null)
        onCleanup(controller.onChange(t => this.current.set(t)));
    });
    effect(() => {
      this.controller();
      this.announcer.announce(this.heading(), AnnouncementPoliteness.Polite);
    });
    effect(() => {
      if (this.actions().length === 0 && !this.isForgotten() && !this.isElsewhere() && this.refusal() === null && this.host.contains(this.host.ownerDocument.activeElement))
        this.focusLeaving.emit();
    });
  }

  public focusClose(): void {
    this.closeButton()?.nativeElement.focus();
  }

  protected act(controller: PaneController, action: Exclude<PageStateAction,
    typeof PageStateAction.Close | typeof PageStateAction.AllowSite | typeof PageStateAction.NotNow>): void {
    if (action === PageStateAction.ChooseFile) {
      this.chooseFile.emit();
      return;
    }
    if (action === PageStateAction.CopyAddress) {
      this.run(this.clipboard.writeTextAsync(this.status().url)
        .then(isCopied => this.announcer.announce(isCopied ? Resources.addressCopied : Resources.addressNotCopied, AnnouncementPoliteness.Polite)));
      return;
    }
    this.focusLeaving.emit();
    this.run(action === PageStateAction.Back ? controller.goBackAsync() : controller.reloadAsync());
  }

  private run(answer: Promise<unknown>): void {
    answer.catch((error: unknown) => this.errors.handleError(error));
  }
}
