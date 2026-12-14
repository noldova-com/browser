/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ViewEvent } from "../models/view-event.ts";
import type { ViewKeyEvent } from "../models/view-key-event.ts";
import type { ViewLoadFailureEvent } from "../models/view-load-failure-event.ts";
import type { ViewNewWindowEvent } from "../models/view-new-window-event.ts";
import type { ViewRefusalEvent } from "../models/view-refusal-event.ts";
import type { ViewStateEvent } from "../models/view-state-event.ts";

export class PaneHearing {
  private readonly changeStatus: (event: ViewEvent) => void;
  private readonly newWindowListeners: Set<(event: ViewNewWindowEvent) => void> = new Set<(event: ViewNewWindowEvent) => void>();
  private readonly redirectListeners: Set<(event: ViewRefusalEvent) => boolean> = new Set<(event: ViewRefusalEvent) => boolean>();
  private readonly pressListeners: Set<(event: ViewRefusalEvent) => boolean> = new Set<(event: ViewRefusalEvent) => boolean>();
  private readonly keyListeners: Set<(event: ViewKeyEvent) => void> = new Set<(event: ViewKeyEvent) => void>();
  private readonly zoomListeners: Set<(factor: number) => void> = new Set<(factor: number) => void>();
  private readonly faviconListeners: Set<(image: string | null) => void> = new Set<(image: string | null) => void>();
  private cancelled: string | null = null;
  private factor: number = 1;
  private image: string | null = null;
  private imageAddress: string | null = null;
  private hasImageReport: boolean = false;

  public constructor(changeStatus: (event: ViewEvent) => void) {
    this.changeStatus = changeStatus;
  }

  public get zoom(): number {
    return this.factor;
  }

  public get favicon(): string | null {
    return this.image;
  }

  public onNewWindow(listener: (event: ViewNewWindowEvent) => void): () => void {
    this.newWindowListeners.add(listener);
    return () => this.newWindowListeners.delete(listener);
  }

  public onKey(listener: (event: ViewKeyEvent) => void): () => void {
    this.keyListeners.add(listener);
    return () => this.keyListeners.delete(listener);
  }

  public onZoom(listener: (factor: number) => void): () => void {
    this.zoomListeners.add(listener);
    return () => this.zoomListeners.delete(listener);
  }

  public onFavicon(listener: (image: string | null) => void): () => void {
    this.faviconListeners.add(listener);
    return () => this.faviconListeners.delete(listener);
  }

  public onRefusedRedirect(listener: (event: ViewRefusalEvent) => boolean): () => void {
    this.redirectListeners.add(listener);
    return () => this.redirectListeners.delete(listener);
  }

  public onRefusedPress(listener: (event: ViewRefusalEvent) => boolean): () => void {
    this.pressListeners.add(listener);
    return () => this.pressListeners.delete(listener);
  }

  public change(event: ViewEvent): void {
    this.changeStatus(event);
  }

  public openWindow(event: ViewNewWindowEvent): void {
    for (const listener of [...this.newWindowListeners])
      listener(event);
  }

  public pressKey(event: ViewKeyEvent): void {
    for (const listener of [...this.keyListeners])
      listener(event);
  }

  public zoomTo(factor: number): number {
    if (factor !== this.factor) {
      this.factor = factor;
      for (const listener of [...this.zoomListeners])
        listener(factor);
    }
    return factor;
  }

  public showFavicon(image: string | null): void {
    if (!this.hasImageReport || image !== this.image) {
      this.hasImageReport = true;
      this.image = image;
      for (const listener of [...this.faviconListeners])
        listener(image);
    }
  }

  public refuse(event: ViewRefusalEvent): void {
    this.cancelled = event.origin;
    const listeners: readonly ((event: ViewRefusalEvent) => boolean)[] = event.isRedirect ? [...this.redirectListeners] : event.isFromPress ? [...this.pressListeners] : [];
    if (!listeners.some(t => t(event)))
      this.changeStatus(event);
  }

  public fail(event: ViewLoadFailureEvent): void {
    if (this.cancelled !== null && URL.parse(event.address)?.origin === this.cancelled)
      this.cancelled = null;
    else
      this.changeStatus(event);
  }

  public show(event: ViewStateEvent): void {
    if (event.isLoading || this.imageAddress !== event.address) {
      this.imageAddress = event.address;
      this.hasImageReport = false;
    }
    if (!event.isLoading)
      this.cancelled = null;
    this.changeStatus(event);
  }

  public clear(): void {
    this.newWindowListeners.clear();
    this.redirectListeners.clear();
    this.pressListeners.clear();
    this.keyListeners.clear();
    this.zoomListeners.clear();
    this.faviconListeners.clear();
  }
}
