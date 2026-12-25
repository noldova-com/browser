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

import { Resources } from "../../resources.ts";
import { RefusedRequest } from "../enums/refused-request.ts";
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
  // The devices of the person's last yes that the page hasn't had since, which the system may still refuse.
  private unsure: readonly WebViewPermission[] = [];

  // The question the person sees; the others wait for its end.
  public readonly question: Signal<PermissionQuestion | null> = computed(() => this.waiting()[0] ?? null);
  // The devices of the person's yes, until the tab leaves the site, an agent acts there, the system refuses or the person takes the yes back. An answer outlives a load of the page,
  // except in a tab an agent has used, where it holds for one request. Noldova Desktop doesn't tell what the page got since it loaded, nor when it stops, so the mark stays there too.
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
        if (!Object.isString(origin))
          break;
        const used: readonly WebViewPermission[] = PagePermissions.read(permissions);
        this.use(origin, used);
        this.unsure = this.unsure.filter(t => !used.includes(t));
        break;
      }
      case WebViewEventKind.State: {
        const { address } = event.details;
        if (Object.isString(address) && URL.parse(address)?.origin !== this.site)
          this.leave();
        break;
      }
      case WebViewEventKind.RequestRefused:
        if (event.details["request"] === Resources.refusedRequestNames[RefusedRequest.SystemPermission])
          this.remove(this.unsure);
        break;
      case WebViewEventKind.Controlled:
        // No earlier answer counts in a tab an agent has controlled.
        if (event.details["isControlled"] === true)
          this.leave();
        break;
      case WebViewEventKind.Closed:
      case WebViewEventKind.Crashed:
        this.waiting.set([]);
        this.leave();
        break;
      default:
        break;
    }
  }

  // The person took the site's permission back.
  public takeBack(origin: string, permission: WebViewPermission): void {
    if (this.site === origin)
      this.remove([permission]);
  }

  public async answerAsync(question: PermissionQuestion, answer: WebViewPermissionAnswer): Promise<void> {
    this.end(question.id);
    // The system's refusal may come before the answer's own result, so the devices count from the press on.
    const added: readonly WebViewPermission[] = answer === WebViewPermissionAnswer.Allow || answer === WebViewPermissionAnswer.AllowOnce
      ? this.use(question.origin, question.permissions) : [];
    if (added.length > 0)
      this.unsure = added;
    let isTaken: boolean = false;
    try {
      isTaken = await this.view?.answerPermissionAsync(question.id, answer) === true;
    }
    finally {
      if (!isTaken)
        this.remove(added);
    }
  }

  // The devices the site didn't have before.
  private use(origin: string, permissions: readonly WebViewPermission[]): readonly WebViewPermission[] {
    const kept: readonly WebViewPermission[] = this.site === origin ? this.devices() : [];
    const added: readonly WebViewPermission[] = PagePermissions.DEVICES.filter(t => permissions.includes(t) && !kept.includes(t));
    if (added.length > 0) {
      this.site = origin;
      this.setDevices(PagePermissions.DEVICES.filter(t => kept.includes(t) || added.includes(t)));
    }
    return added;
  }

  private remove(permissions: readonly WebViewPermission[]): void {
    this.unsure = this.unsure.filter(t => !permissions.includes(t));
    if (this.devices().some(t => permissions.includes(t)))
      this.setDevices(this.devices().filter(t => !permissions.includes(t)));
  }

  private leave(): void {
    this.site = null;
    this.unsure = [];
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
