/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { WebViewEventKind, type WebViewEvent, WebViewPermission, WebViewPermissionAnswer } from "@noldova/desktop.protocol";
import type { IWebViewHandle } from "@noldova/desktop.window";

import { PermissionQuestion } from "../models/permission-question.ts";
import type { PaneController } from "./pane-controller.ts";

// What the page of one tab asks the person for, and which devices they let it use.
export class PagePermissions {
  private static readonly DEVICES: readonly WebViewPermission[] = [WebViewPermission.Camera, WebViewPermission.Microphone];
  private static readonly pages: WeakMap<PaneController, PagePermissions> = new WeakMap<PaneController, PagePermissions>();
  private readonly view: IWebViewHandle | null;
  private readonly waiting: WritableSignal<readonly PermissionQuestion[]> = signal([]);
  private readonly devices: WritableSignal<readonly WebViewPermission[]> = signal([]);
  private readonly deviceListeners: Set<() => void> = new Set<() => void>();
  private site: string | null = null;
  private isLeaving: boolean = false;

  // The question the person sees; the others wait for its end.
  public readonly question: Signal<PermissionQuestion | null> = computed(() => this.waiting()[0] ?? null);
  // The devices the person let the site use, until the tab leaves the site or its page loads again. Noldova Desktop doesn't tell when a page stops using them.
  public readonly used: Signal<readonly WebViewPermission[]> = this.devices.asReadonly();

  private constructor(view: IWebViewHandle | null) {
    this.view = view;
  }

  // The one of a pane, which its controller starts with its view.
  public static of(controller: PaneController, view: IWebViewHandle | null = null): PagePermissions {
    const known: PagePermissions | undefined = PagePermissions.pages.get(controller);
    if (!Object.isUndefined(known))
      return known;
    const permissions: PagePermissions = new PagePermissions(view);
    PagePermissions.pages.set(controller, permissions);
    return permissions;
  }

  public onUsedChanged(listener: () => void): () => void {
    this.deviceListeners.add(listener);
    return () => this.deviceListeners.delete(listener);
  }

  public hear(event: WebViewEvent): void {
    switch (event.kind) {
      case WebViewEventKind.PermissionRequested: {
        const { id, origin, permissions, canRemember } = event.details;
        const asked: readonly WebViewPermission[] = PagePermissions.read(permissions);
        if (Object.isString(id) && Object.isString(origin) && asked.length > 0)
          this.waiting.update(t => [...t, new PermissionQuestion(id, origin, asked, canRemember === true)]);
        break;
      }
      case WebViewEventKind.PermissionSettled:
        this.end(event.details["id"]);
        break;
      case WebViewEventKind.PermissionUsed: {
        const { origin, permissions } = event.details;
        if (Object.isString(origin))
          this.use(origin, PagePermissions.read(permissions));
        break;
      }
      case WebViewEventKind.State: {
        const { address, isLoading } = event.details;
        if ((this.isLeaving && isLoading === false) || (Object.isString(address) && URL.parse(address)?.origin !== this.site))
          this.leave();
        break;
      }
      case WebViewEventKind.Closed:
      case WebViewEventKind.Crashed:
        this.waiting.set([]);
        this.leave();
        break;
      default:
        break;
    }
  }

  // The tab goes somewhere, or loads its page again, by the browser itself. Once that page is there, nothing of the one before counts.
  public noteStart(): void {
    this.isLeaving = true;
  }

  // It stays where it is after all.
  public noteStay(): void {
    this.isLeaving = false;
  }

  public async answerAsync(question: PermissionQuestion, answer: WebViewPermissionAnswer): Promise<void> {
    this.end(question.id);
    const isTaken: boolean = await this.view?.answerPermissionAsync(question.id, answer) === true;
    if (isTaken && (answer === WebViewPermissionAnswer.Allow || answer === WebViewPermissionAnswer.AllowOnce))
      this.use(question.origin, question.permissions);
  }

  private use(origin: string, permissions: readonly WebViewPermission[]): void {
    const added: readonly WebViewPermission[] = permissions.filter(t => PagePermissions.DEVICES.includes(t));
    if (added.length === 0)
      return;
    const kept: readonly WebViewPermission[] = this.site === origin && !this.isLeaving ? this.devices() : [];
    this.site = origin;
    this.isLeaving = false;
    this.setDevices(PagePermissions.DEVICES.filter(t => kept.includes(t) || added.includes(t)));
  }

  private leave(): void {
    this.site = null;
    this.isLeaving = false;
    if (this.devices().length > 0)
      this.setDevices([]);
  }

  private setDevices(devices: readonly WebViewPermission[]): void {
    this.devices.set(devices);
    for (const listener of [...this.deviceListeners])
      listener();
  }

  private end(id: unknown): void {
    this.waiting.update(t => t.filter(u => u.id !== id));
  }

  private static read(value: unknown): readonly WebViewPermission[] {
    return Array.isArray(value) ? Object.values(WebViewPermission).filter(t => value.includes(t)) : [];
  }
}
