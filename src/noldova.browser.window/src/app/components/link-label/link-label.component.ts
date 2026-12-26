/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, ElementRef, type InputSignal, type Signal, type WritableSignal, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild
} from "@angular/core";
import { WebViewEventKind } from "@noldova/desktop.protocol";
import type { IWebViewHandle, IWebViewLink } from "@noldova/desktop.window";

import { Resources } from "../../../resources.ts";
import { LabelPlace } from "../../models/label-place.ts";
import { LinkAddress } from "../../models/link-address.ts";

// The address of the link the person points at or reached with the keyboard, over their page's corner. It is a popover, so it also shows over a
// page in full screen, and it takes nothing the page would get. The address stays here: it isn't logged, saved or sent to the runtime part.
@Component({
  selector: "nol-browser-link-label",
  templateUrl: "./link-label.component.html",
  styleUrl: "./link-label.component.css",
  host: {
    "aria-hidden": "true",
    "class": "nol-browser-link-label",
    "popover": "manual",
    "[class.nol-browser-link-label-full]": "isFullScreen()",
    "[style.position-anchor]": "anchor()",
    "(document:fullscreenchange)": "raise()"
  }
})
export class LinkLabelComponent {
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly link: WritableSignal<IWebViewLink | null> = signal(null);
  private readonly hasLink: Signal<boolean> = computed(() => !Object.isNull(this.link()));
  private readonly isDue: WritableSignal<boolean> = signal(false);
  private readonly address: Signal<string | null> = computed(() => this.link()?.address ?? null);

  private readonly start: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("start");

  protected readonly isFullScreen: WritableSignal<boolean> = signal(false);
  protected readonly shown: Signal<LinkAddress | null> = computed(() => {
    const address: string | null = this.address();
    return !this.isDue() || Object.isNull(address) ? null : LinkAddress.read(address);
  });

  // The view whose page shows, or null while none does.
  public readonly view: InputSignal<IWebViewHandle | null> = input.required<IWebViewHandle | null>();
  public readonly page: InputSignal<HTMLElement> = input.required<HTMLElement>();
  // The name the page's element carries as a CSS anchor.
  public readonly anchor: InputSignal<string> = input.required<string>();

  public constructor() {
    effect(onCleanup => {
      const view: IWebViewHandle | null = this.view();
      if (Object.isNull(view))
        return;
      const endLinks: () => void = view.watchLink(t => this.link.set(t));
      const endEvents: () => void = view.subscribe(t => {
        if (t.kind === WebViewEventKind.FullScreen)
          this.isFullScreen.set(view.isFullScreen);
      });
      untracked(() => this.isFullScreen.set(view.isFullScreen));
      onCleanup(() => {
        endLinks();
        endEvents();
        this.link.set(null);
      });
    });
    effect(onCleanup => {
      if (!this.hasLink())
        return;
      const timer: ReturnType<typeof setTimeout> = setTimeout(() => this.isDue.set(true), Resources.linkLabelDelayMilliseconds);
      onCleanup(() => {
        clearTimeout(timer);
        this.isDue.set(false);
      });
    });
    afterRenderEffect(() => {
      const isShown: boolean = !Object.isNull(this.shown());
      this.element.togglePopover(isShown);
      if (isShown) {
        this.place(this.link()?.pointer ?? null, this.isFullScreen());
        this.cut();
      }
    });
  }

  // What shows full screen after the label covers it, so the label shows again.
  protected raise(): void {
    if (Object.isNull(this.shown()))
      return;
    this.element.togglePopover(false);
    this.element.togglePopover(true);
  }

  private place(pointer: IWebViewLink["pointer"], isFullScreen: boolean): void {
    const window: Window & typeof globalThis = this.element.ownerDocument.defaultView ?? globalThis.window;
    const page: DOMRect = isFullScreen ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : this.page().getBoundingClientRect();
    this.element.classList.remove(Resources.linkLabelCutClass);
    this.start().nativeElement.style.maxWidth = "";
    const rem: number = Number.parseFloat(window.getComputedStyle(this.element.ownerDocument.documentElement).fontSize);
    const words: number = [...this.element.children].reduce((sum, t) => sum + t.scrollWidth, 0);
    const style: CSSStyleDeclaration = window.getComputedStyle(this.element);
    const around: number = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce((sum, t) => sum + Number.parseFloat(t), 0);
    const place: LabelPlace = LabelPlace.find(pointer, words + around, page.width, page.height, rem);
    this.element.classList.toggle(Resources.linkLabelEndClass, place.isAtEnd);
    this.element.style.maxWidth = Object.isNull(place.limit) ? "" : `${place.limit}px`;
  }

  // Cuts the address before its end when it doesn't fit, right after a whole character: the engine's own cut would leave the rest of a character's
  // width empty after the dots, which would look like a space in the address.
  private cut(): void {
    const start: HTMLElement = this.start().nativeElement;
    const text: ChildNode | null = start.firstChild;
    if (!(text instanceof Text) || start.scrollWidth <= start.clientWidth)
      return;
    this.element.classList.add(Resources.linkLabelCutClass);
    const room: number = start.getBoundingClientRect().width;
    const range: Range = start.ownerDocument.createRange();
    range.setStart(text, 0);
    let width: number = 0;
    let fits: number = 0;
    let over: number = text.length;
    while (over - fits > 1) {
      const middle: number = Math.floor((fits + over) / 2);
      range.setEnd(text, middle);
      const measured: number = range.getBoundingClientRect().width;
      if (measured > room)
        over = middle;
      else {
        fits = middle;
        width = measured;
      }
    }
    start.style.maxWidth = `${width}px`;
  }
}
