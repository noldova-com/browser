/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, DestroyRef, ElementRef, ErrorHandler, type InputSignal, type OutputEmitterRef, type Signal, type WritableSignal, computed, effect, inject, input, output, signal, untracked
} from "@angular/core";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ToolbarButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { PaneState } from "../../enums/pane-state.ts";
import type { PaneStatus } from "../../models/pane-status.ts";
import type { PaneController } from "../../services/pane-controller.ts";

// The page's zoom over its top right corner, from each step the person zooms it by until a moment after the last. It is a popover, which shows over
// the page and leaves the focus where it is, and says the zoom once the steps pause, whether or not the page shows.
@Component({
  selector: "nol-browser-zoom-panel",
  imports: [ButtonComponent, ToolbarButtonComponent],
  templateUrl: "./zoom-panel.component.html",
  styleUrl: "./zoom-panel.component.css",
  host: {
    "class": "nol-browser-zoom-panel",
    "popover": "manual",
    "role": "group",
    "[attr.aria-label]": "resources.zoom",
    "[style.position-anchor]": "anchor()",
    "(mousedown)": "startPress($event)",
    "(document:mouseup)": "endPress()",
    "(pointerenter)": "isPointedAt.set(true)",
    "(pointerleave)": "isPointedAt.set(false)",
    "(focusin)": "isFocused.set(true)",
    "(focusout)": "isFocused.set(false)",
    "(document:keydown.escape)": "close()",
    "(document:fullscreenchange)": "close()"
  }
})
export class ZoomPanelComponent {
  private static count: number = 0;
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly errors: ErrorHandler = inject(ErrorHandler);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly lifetime: DestroyRef = inject(DestroyRef);
  private readonly group: string = `${Resources.zoomPanelId}${String(ZoomPanelComponent.count++)}`;
  private readonly isOpen: WritableSignal<boolean> = signal(false);

  // Counts the person's steps on this page's controller, after each of which the panel stays its whole time again and the zoom waits its whole pause to be said.
  private readonly steps: WritableSignal<number> = signal(0);

  private isPressed: boolean = false;

  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly isPointedAt: WritableSignal<boolean> = signal(false);
  protected readonly isFocused: WritableSignal<boolean> = signal(false);
  protected readonly zoom: WritableSignal<number> = signal(1);
  protected readonly percent: Signal<string> = computed(() => Resources.formatZoom(this.zoom()));
  protected readonly canReset: Signal<boolean> = computed(() => {
    this.zoom();
    this.steps();
    return this.controller().canResetZoom;
  });

  public readonly controller: InputSignal<PaneController> = input.required<PaneController>();
  // Whether the tab shows its page, which alone has the panel.
  public readonly isPageShown: InputSignal<boolean> = input.required<boolean>();
  // The name the page's element carries as a CSS anchor.
  public readonly anchor: InputSignal<string> = input.required<string>();
  // The focus goes to the page: the panel closed with it, or a press on the panel took it off the page.
  public readonly focusLeaving: OutputEmitterRef<void> = output<void>();

  public constructor() {
    effect(onCleanup => {
      const controller: PaneController = this.controller();
      let was: PaneStatus = controller.status;
      untracked(() => this.zoom.set(controller.zoom));
      const ends: readonly (() => void)[] = [
        controller.onZoom(t => this.zoom.set(t)),
        controller.onPersonZoom(t => this.show(t)),
        controller.onChange(t => {
          if (t.url !== was.url || (t.state === PaneState.Loading && was.state !== PaneState.Loading))
            this.close();
          was = t;
        })
      ];
      onCleanup(() => {
        for (const end of ends)
          end();
        this.steps.set(0);
        this.close();
      });
    });
    effect(() => {
      if (!this.isPageShown())
        untracked(() => this.close());
    });
    effect(onCleanup => {
      if (this.isOpen())
        onCleanup(this.controller().watchDismissal(() => this.close()));
    });
    effect(onCleanup => {
      if (this.steps() === 0)
        return;
      const message: string = Resources.formatZoomed(untracked(() => this.zoom()));
      const timer: ReturnType<typeof setTimeout> = setTimeout(() => this.announcer.announce(message, AnnouncementPoliteness.Polite, { group: this.group }), Resources.zoomPauseMilliseconds);
      onCleanup(() => clearTimeout(timer));
    });
    effect(onCleanup => {
      this.steps();
      if (!this.isOpen() || this.isPointedAt() || this.isFocused())
        return;
      const timer: ReturnType<typeof setTimeout> = setTimeout(() => this.close(), Resources.zoomPanelMilliseconds);
      onCleanup(() => clearTimeout(timer));
    });
  }

  // A press on it leaves the focus where it is in the window. The engine still takes it off a page's view, to nowhere, before the press ends.
  protected startPress(event: MouseEvent): void {
    event.preventDefault();
    this.isPressed = true;
  }

  protected endPress(): void {
    const { activeElement, body }: Document = this.element.ownerDocument;
    if (this.isPressed && activeElement === body)
      this.focusLeaving.emit();
    this.isPressed = false;
  }

  protected zoomIn(): void {
    this.run(this.controller().zoomInAsync());
  }

  protected zoomOut(): void {
    this.run(this.controller().zoomOutAsync());
  }

  protected reset(): void {
    if (this.canReset())
      this.run(this.controller().resetZoomAsync());
  }

  protected close(): void {
    if (!untracked(() => this.isOpen()))
      return;
    const hadFocus: boolean = this.element.contains(this.element.ownerDocument.activeElement);
    this.isOpen.set(false);
    this.isPointedAt.set(false);
    this.isFocused.set(false);
    this.element.togglePopover(false);
    if (hadFocus && !this.lifetime.destroyed)
      this.focusLeaving.emit();
  }

  private show(zoom: number): void {
    this.zoom.set(zoom);
    this.steps.update(t => t + 1);
    if (!this.isPageShown())
      return;
    this.isOpen.set(true);
    this.element.togglePopover(true);
  }

  private run(zoom: Promise<number>): void {
    zoom.catch((error: unknown) => this.errors.handleError(error));
  }
}
