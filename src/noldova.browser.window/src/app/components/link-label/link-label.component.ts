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
import { LabelText } from "../../models/label-text.ts";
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
    "(document:fullscreenchange)": "raise()",
    "(window:resize)": "resize()"
  }
})
export class LinkLabelComponent {
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly link: WritableSignal<IWebViewLink | null> = signal(null);
  private readonly hasLink: Signal<boolean> = computed(() => !Object.isNull(this.link()));
  private readonly isDue: WritableSignal<boolean> = signal(false);
  private readonly address: Signal<string | null> = computed(() => this.link()?.address ?? null);

  // Counts the changes of the room for the label and of its own size, after each of which it finds its place and its cut again.
  private readonly resizes: WritableSignal<number> = signal(0);

  // The first part of the drawn address, or undefined until the template has drawn one: the address may come while the page isn't drawn.
  private readonly drawn: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("scheme");
  private readonly scheme: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("scheme");
  private readonly host: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("host");
  private readonly start: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("start");
  private readonly dots: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("dots");
  private readonly end: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("end");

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
    effect(onCleanup => {
      if (!this.isDue())
        return;
      const observer: ResizeObserver = new ResizeObserver(() => this.resize());
      observer.observe(this.page());
      observer.observe(this.element);
      onCleanup(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      const isShown: boolean = !Object.isNull(this.shown()) && !Object.isUndefined(this.drawn());
      this.element.togglePopover(isShown);
      if (isShown) {
        this.resizes();
        this.place(this.link()?.pointer ?? null, this.isFullScreen());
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

  protected resize(): void {
    this.resizes.update(t => t + 1);
  }

  private place(pointer: IWebViewLink["pointer"], isFullScreen: boolean): void {
    const page: DOMRect = isFullScreen ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : this.page().getBoundingClientRect();
    const rem: number = Number.parseFloat(window.getComputedStyle(this.element.ownerDocument.documentElement).fontSize);
    const style: CSSStyleDeclaration = window.getComputedStyle(this.element);
    const around: number = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce((sum, t) => sum + Number.parseFloat(t), 0);
    const words: number = [this.scheme(), this.host(), this.start(), this.end()].reduce((sum, t) => sum + LabelText.of(t.nativeElement).width, 0);
    const place: LabelPlace = LabelPlace.find(pointer, words + around, page.width, page.height, rem);
    this.element.classList.toggle(Resources.linkLabelEndClass, place.isAtEnd);
    this.element.style.maxWidth = Object.isNull(place.limit) ? "" : `${place.limit}px`;
    this.cut(words, around);
  }

  // Cuts an address that doesn't fit. The path before its end goes first, then the end from its left, so the last characters stay longest, and the
  // website's name last. Each cut is right beside a whole character: the engine's own would leave the rest of a character's width empty beside the
  // dots, which would look like a space in the address.
  private cut(words: number, around: number): void {
    const host: HTMLElement = this.host().nativeElement;
    const start: HTMLElement = this.start().nativeElement;
    const end: HTMLElement = this.end().nativeElement;
    for (const part of [host, start, end])
      part.style.maxWidth = "";
    this.element.classList.remove(Resources.linkLabelCutClass);
    const room: number = this.element.getBoundingClientRect().width - around;
    if (words <= room + Resources.linkLabelRounding)
      return;
    this.element.classList.add(Resources.linkLabelCutClass);
    const rest: number = room - LabelText.of(this.scheme().nativeElement).width - this.dots().nativeElement.getBoundingClientRect().width;
    const name: LabelText = LabelText.of(host);
    const last: LabelText = LabelText.of(end);
    const nameWidth: number = name.firstWithin(rest);
    const lastWidth: number = nameWidth < name.width ? 0 : last.lastWithin(rest - nameWidth);
    const startWidth: number = lastWidth < last.width || nameWidth < name.width ? 0 : LabelText.of(start).firstWithin(rest - nameWidth - lastWidth);
    host.style.maxWidth = `${nameWidth}px`;
    start.style.maxWidth = `${startWidth}px`;
    end.style.maxWidth = `${lastWidth}px`;
  }
}
