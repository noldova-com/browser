/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, ElementRef, Injector, type WritableSignal, afterNextRender, effect, inject, input, output, signal, untracked } from "@angular/core";
import { ButtonComponent, ButtonVariant, OverlaySide, PopoverDirective, ProgressComponent, ToolbarButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import type { DownloadRow } from "../../models/download-row.ts";
import type { Downloads } from "../../services/downloads.ts";

@Component({
  selector: "nol-browser-downloads",
  imports: [ButtonComponent, ProgressComponent, ToolbarButtonComponent, TooltipDirective],
  templateUrl: "./downloads.component.html",
  styleUrl: "./downloads.component.css",
  hostDirectives: [{ directive: PopoverDirective, inputs: ["label"] }],
  host: { "class": "nol-browser-downloads" }
})
export class DownloadsComponent {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly timers: Map<string, ReturnType<typeof setTimeout>> = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly ready: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  private isDestroyed: boolean = false;

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly below: OverlaySide = OverlaySide.below;

  public readonly downloads = input.required<Downloads>();
  public readonly closed = output<void>();
  public readonly pageOpened = output<string>();

  public constructor() {
    effect(() => {
      const waiting: readonly DownloadRow[] = this.downloads().rows().filter(t => t.isWaiting);
      untracked(() => {
        for (const { id } of waiting)
          if (!this.timers.has(id))
            this.timers.set(id, setTimeout(() => this.ready.update(t => new Set<string>([...t, id])), Resources.downloadQuestionPauseMilliseconds));
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.isDestroyed = true;
      for (const timer of this.timers.values())
        clearTimeout(timer);
    });
  }

  // A press right after the row came was meant for the page or for another row, so it starts nothing.
  protected allow(row: DownloadRow): void {
    if (this.isSettled(row))
      this.run(this.downloads().allowAsync(row.id));
  }

  protected pauseOrResume(row: DownloadRow): void {
    this.run(row.isPaused ? this.downloads().resumeAsync(row.id) : this.downloads().pauseAsync(row.id));
  }

  protected cancel(row: DownloadRow): void {
    this.run(this.downloads().cancelAsync(row.id));
  }

  // A waiting row that just came opened the list under the pointer or moved this row there, so the press was meant for something else.
  protected open(row: DownloadRow): void {
    if (this.downloads().rows().every(t => this.isSettled(t)))
      this.run(this.downloads().openAsync(row.id));
  }

  protected showInFolder(row: DownloadRow): void {
    this.run(this.downloads().showInFolderAsync(row.id));
  }

  protected clear(): void {
    this.run(this.downloads().clearAsync());
  }

  private isSettled(row: DownloadRow): boolean {
    return !row.isWaiting || this.ready().has(row.id);
  }

  // The pressed button may go with what it did, and the list then keeps the focus. The list itself may have closed meanwhile.
  private run(action: Promise<void>): void {
    void action.then(() => {
      if (!this.isDestroyed)
        afterNextRender(() => this.keepFocus(), { injector: this.injector });
    });
  }

  private keepFocus(): void {
    if (this.host.ownerDocument.activeElement === this.host.ownerDocument.body)
      this.host.focus();
  }
}
