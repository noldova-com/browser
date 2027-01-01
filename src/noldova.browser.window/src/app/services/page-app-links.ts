/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";
import { WebViewEventKind, type WebViewEvent } from "@noldova/desktop.protocol";
import type { IWebViewHandle } from "@noldova/desktop.window";

import { AppLinkQuestion } from "../models/app-link-question.ts";
import type { PaneController } from "./pane-controller.ts";

// Which other app a link the person pressed in the page of one tab would open. Noldova Desktop follows one link at a time and asks each time.
export class PageAppLinks {
  private static readonly pages: WeakMap<PaneController, PageAppLinks> = new WeakMap<PaneController, PageAppLinks>();
  private readonly view: IWebViewHandle | null;
  private readonly asked: WritableSignal<AppLinkQuestion | null> = signal(null);

  public readonly question: Signal<AppLinkQuestion | null> = this.asked.asReadonly();

  private constructor(view: IWebViewHandle | null) {
    this.view = view;
  }

  // The one of a pane, which its controller starts with its view.
  public static of(controller: PaneController, view: IWebViewHandle | null = null): PageAppLinks {
    const known: PageAppLinks | undefined = PageAppLinks.pages.get(controller);
    if (!Object.isUndefined(known))
      return known;
    const links: PageAppLinks = new PageAppLinks(view);
    PageAppLinks.pages.set(controller, links);
    return links;
  }

  public hear(event: WebViewEvent): void {
    switch (event.kind) {
      case WebViewEventKind.AppLinkRequested: {
        const { id, origin, app } = event.details;
        if (Object.isString(id) && Object.isString(origin) && Object.isString(app))
          this.asked.set(new AppLinkQuestion(id, origin, app));
        break;
      }
      case WebViewEventKind.AppLinkSettled:
        this.asked.update(t => t?.id === event.details["id"] ? null : t);
        break;
      case WebViewEventKind.Closed:
      case WebViewEventKind.Crashed:
        this.asked.set(null);
        break;
      default:
        break;
    }
  }

  // An answer to a question another one took the place of, or that ended, goes nowhere.
  public async answerAsync(question: AppLinkQuestion, isOpened: boolean): Promise<void> {
    if (this.asked() !== question)
      return;
    this.asked.set(null);
    await this.view?.answerAppLinkAsync?.(question.id, isOpened);
  }
}
