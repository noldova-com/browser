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
import { PageKeys } from "../../services/page-keys.ts";
import type { PaneController } from "../../services/pane-controller.ts";
import { ZoomWheel } from "../../services/zoom-wheel.ts";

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
    "(mousedown)": "$event.preventDefault()",
    "(document:mousedown)": "startPress($event)",
    "(document:mouseup)": "endPress()",
    "(window:focus)": "noteWindowFocus()",
    "(wheel)": "turnWheel($event)",
    "(pointermove)": "noteMove($event)",
    "(pointerleave)": "isPointedAt.set(false)",
    "(focusin)": "isFocused.set(true)",
    "(focusout)": "isFocused.set(false)",
    "(keydown.escape)": "leave($event)",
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

  // Counts the person's steps, after each of which the panel stays its whole time again.
  private readonly steps: WritableSignal<number> = signal(0);

  // The zoom still to be said, which each step replaces and waits its whole pause for, also when it is the same again.
  private readonly unsaid: WritableSignal<string | null> = signal<string | null>(null, { equal: () => false });
  private readonly wheel: ZoomWheel = new ZoomWheel(PageKeys.platformOf(navigator.platform));
  private isPressed: boolean = false;
  // Whether the last press was on the panel and has ended.
  private isReleased: boolean = false;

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
            this.leavePage();
          was = t;
        })
      ];
      onCleanup(() => {
        for (const end of ends)
          end();
        this.leavePage();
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
      const message: string | null = this.unsaid();
      if (message === null)
        return;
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

  // A press on it leaves the focus where it is in the window. The engine still takes it off a page's view, to nowhere, before the press
  // ends or soon after, and tells of it by the window's own focus alone: no element's focus or blur comes.
  protected startPress(event: MouseEvent): void {
    this.isReleased = false;
    this.isPressed = event.target instanceof Node && this.element.contains(event.target);
  }

  protected endPress(): void {
    this.isReleased = this.isPressed;
    this.isPressed = false;
    if (this.isReleased)
      this.returnFocus();
  }

  // The engine is still moving the focus as it tells of it, and ignores a call to move it again until it is done.
  protected noteWindowFocus(): void {
    setTimeout(() => {
      if (this.isReleased)
        this.returnFocus();
    });
  }

  // The panel may come under a mouse that rests, which isn't on it until it moves.
  protected noteMove(event: PointerEvent): void {
    if (event.movementX !== 0 || event.movementY !== 0)
      this.isPointedAt.set(true);
  }

  // The panel lies over the page, so the wheel zooms the page from there as it does beside the panel.
  protected turnWheel(event: WheelEvent): void {
    const step: number = this.wheel.turn(event);
    if (step > 0)
      this.zoomIn();
    else if (step < 0)
      this.zoomOut();
  }

  // The page's own Escape, which stops a load, is the next one.
  protected leave(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.close();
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
    const { activeElement, body }: Document = this.element.ownerDocument;
    const hadFocus: boolean = this.element.contains(activeElement) || (this.isPressed && activeElement === body);
    this.isOpen.set(false);
    this.isPressed = false;
    this.isReleased = false;
    this.isPointedAt.set(false);
    this.isFocused.set(false);
    this.element.togglePopover(false);
    if (hadFocus && !this.lifetime.destroyed)
      this.focusLeaving.emit();
  }

  private returnFocus(): void {
    const { activeElement, body }: Document = this.element.ownerDocument;
    if (activeElement === body)
      this.focusLeaving.emit();
  }

  private leavePage(): void {
    this.unsaid.set(null);
    this.close();
  }

  private show(zoom: number): void {
    this.zoom.set(zoom);
    this.steps.update(t => t + 1);
    this.unsaid.set(Resources.formatZoomed(zoom));
    if (!this.isPageShown())
      return;
    this.isOpen.set(true);
    this.element.togglePopover(true);
  }

  private run(zoom: Promise<number>): void {
    zoom.catch((error: unknown) => this.errors.handleError(error));
  }
}
