/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { WebViewEventKind, type WebViewEvent, WebViewKeyAccount } from "@noldova/desktop.protocol";
import type { IWebViewHandle } from "@noldova/desktop.window";

import { SecurityKeyRequest } from "../models/security-key-request.ts";
import type { PaneController } from "./pane-controller.ts";

// What the page of one tab waits for the person's security key for. Noldova Desktop tells of it only where the system shows no window of its own.
export class PageSecurityKeys {
  private static readonly pages: WeakMap<PaneController, PageSecurityKeys> = new WeakMap<PaneController, PageSecurityKeys>();
  private readonly view: IWebViewHandle | null;
  private readonly waiting: WritableSignal<readonly SecurityKeyRequest[]> = signal([]);

  // The request the person sees; the others wait for its end.
  public readonly request: Signal<SecurityKeyRequest | null> = computed(() => this.waiting()[0] ?? null);

  private constructor(view: IWebViewHandle | null) {
    this.view = view;
  }

  // The one of a pane, which its controller starts with its view.
  public static of(controller: PaneController, view: IWebViewHandle | null = null): PageSecurityKeys {
    const known: PageSecurityKeys | undefined = PageSecurityKeys.pages.get(controller);
    if (!Object.isUndefined(known))
      return known;
    const keys: PageSecurityKeys = new PageSecurityKeys(view);
    PageSecurityKeys.pages.set(controller, keys);
    return keys;
  }

  public hear(event: WebViewEvent): void {
    switch (event.kind) {
      case WebViewEventKind.SecurityKeyRequested: {
        const { id, origin, frameOrigin, accounts } = event.details;
        if (Object.isString(id) && Object.isString(origin))
          this.show(new SecurityKeyRequest(id, origin, Object.isString(frameOrigin) ? frameOrigin : null, PageSecurityKeys.read(accounts)));
        break;
      }
      case WebViewEventKind.SecurityKeySettled:
        this.end(event.details["id"]);
        break;
      case WebViewEventKind.Closed:
      case WebViewEventKind.Crashed:
        this.waiting.set([]);
        break;
      default:
        break;
    }
  }

  // Signs in with the account, or cancels for null.
  public async answerAsync(request: SecurityKeyRequest, account: string | null): Promise<void> {
    this.end(request.id);
    await this.view?.answerSecurityKeyAsync(request.id, account);
  }

  // A request comes again, with its accounts, once the key holds several for the site.
  private show(request: SecurityKeyRequest): void {
    this.waiting.update(t => t.some(u => u.id === request.id) ? t.map(u => u.id === request.id ? request : u) : [...t, request]);
  }

  private end(id: unknown): void {
    this.waiting.update(t => t.filter(u => u.id !== id));
  }

  private static read(value: unknown): readonly WebViewKeyAccount[] {
    return Array.isArray(value) ? value.map(t => WebViewKeyAccount.fromJson(t)) : [];
  }
}
