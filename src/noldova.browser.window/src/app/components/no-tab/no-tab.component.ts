/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type Signal, type WritableSignal, computed, inject, signal, untracked } from "@angular/core";
import { type ICommandKey, type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { ButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources.ts";
import { LastTabChoice } from "../../enums/last-tab-choice.ts";
import { Pages } from "../../services/pages.ts";

// What a window of an app that is a browser shows while no tab is open in it.
@Component({
  selector: "nol-browser-no-tab",
  imports: [ButtonComponent],
  templateUrl: "./no-tab.component.html",
  styleUrl: "./no-tab.component.css",
  host: { "class": "nol-browser-no-tab" }
})
export class NoTabComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly pages: Pages = Pages.of(this.context);
  private readonly isClosing: WritableSignal<boolean> = signal(false);
  private isDestroyed: boolean = false;
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;

  protected readonly resources: typeof Resources = Resources;
  protected readonly key: Signal<ICommandKey | null> = this.context.keyOf(Resources.newPageCommand);
  // Nothing shows while the window starts, since its first tab is about to open, nor while the window closes with its last tab.
  protected readonly isShown: Signal<boolean> = computed(() => this.pages.start.isOver() && !this.isClosing());

  // Desktop makes this component once the last tab is gone, however it closed and whichever module's it was, and at a start before the tabs are known.
  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.isDestroyed = true;
      clearTimeout(this.timer);
    });
    if (untracked(this.pages.start.isOver) && this.context.isBrowserApp && this.context.readSetting(Resources.lastTabSetting) === LastTabChoice.CloseWindow)
      void this.closeWindowAsync();
  }

  protected open(): void {
    this.pages.openBeside(null);
  }

  // The person may keep the window open when it asks about something unsaved, so what they can do in it shows again.
  private async closeWindowAsync(): Promise<void> {
    this.isClosing.set(true);
    try {
      await this.pages.keepLastAsync();
    }
    catch (error) {
      this.context.log(Resources.formatLastTabNotKept(error));
    }
    // A tab opened meanwhile, so the window is in use again.
    if (this.isDestroyed)
      return;
    try {
      await this.context.closeWindowAsync();
    }
    catch (error) {
      this.context.log(Resources.formatWindowNotClosed(error));
    }
    finally {
      // The window is only asked to close, so it is still here for a moment.
      if (!this.isDestroyed)
        this.timer = setTimeout(() => this.isClosing.set(false), Resources.closingPauseMilliseconds);
    }
  }
}
