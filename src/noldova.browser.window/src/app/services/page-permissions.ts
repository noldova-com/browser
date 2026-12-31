/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { WebViewEventKind, type WebViewEvent, WebViewPermission, WebViewPermissionAnswer } from "@noldova/desktop.protocol";
import { type IWebViewHandle, WebViewDismissal } from "@noldova/desktop.window";

import { PermissionQuestion } from "../models/permission-question.ts";
import { TakenBackDevice } from "../models/taken-back-device.ts";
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
  // Counts the times a device was let or used, with that number for each device's last one.
  private uses: number = 0;
  // Counts the times Noldova Desktop ended the page's devices.
  private ends: number = 0;
  private readonly lastUses: Map<WebViewPermission, number> = new Map<WebViewPermission, number>();

  // The devices that go once the document Noldova Desktop told of has loaded.
  private going: readonly TakenBackDevice[] = [];

  // The question the person sees; the others wait for its end.
  public readonly question: Signal<PermissionQuestion | null> = computed(() => this.waiting()[0] ?? null);
  // The devices the page may use. Noldova Desktop doesn't tell which ones a page got, which one the system refused, nor when a page stops, so a device stays here whenever the page may
  // still have it: until the tab leaves the site, an agent acts there, which Noldova Desktop allows only in a page without one, Noldova Desktop ended it, or a new document has loaded after the person took the yes back.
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
      case WebViewEventKind.DevicesEnded: {
        // All the page's devices ended with it, also one whose answer stays: the page that comes after it tells of its own use.
        const { origin, permissions } = event.details;
        const ended: readonly WebViewPermission[] = PagePermissions.read(permissions);
        this.ends += 1;
        if (origin === this.site && this.devices().some(t => ended.includes(t)))
          this.setDevices(this.devices().filter(t => !ended.includes(t)));
        break;
      }
      case WebViewEventKind.State: {
        const { address, isLoading } = event.details;
        if (Object.isString(address) && URL.parse(address)?.origin !== this.site)
          this.leave();
        if (isLoading === false)
          for (const device of this.takeGoing().filter(t => t.origin === this.site))
            this.removeUnused([device.permission], device.uses);
        break;
      }
      case WebViewEventKind.LoadFailed:
        // No new document has loaded, so the wait goes on.
        for (const device of this.takeGoing())
          this.waitForDocument(device);
        break;
      case WebViewEventKind.Controlled:
        // Noldova Desktop lets no agent control a page that holds a device, and no earlier answer counts there afterwards.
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

  // Whether Noldova Desktop has ended the page's devices since now, which also loads the page again.
  public watchEnds(): () => boolean {
    const { ends }: PagePermissions = this;
    return () => this.ends !== ends;
  }

  // The person takes back the site's permission for a device Noldova Desktop doesn't know the page to have, so it ended none. The device stays until a new document has loaded, also when
  // the page keeps itself from loading again. The person's Escape ends the wait, so that the page gets the next one, and the device then stays until the tab leaves the site.
  public takeBack(origin: string, permission: WebViewPermission): void {
    this.waitForDocument(new TakenBackDevice(origin, permission, this.uses));
  }

  public async answerAsync(question: PermissionQuestion, answer: WebViewPermissionAnswer): Promise<void> {
    this.end(question.id);
    // The page may get a device before the answer's own result is known, so it counts from the press on, and stays when the result never comes.
    const added: readonly WebViewPermission[] = answer === WebViewPermissionAnswer.Allow || answer === WebViewPermissionAnswer.AllowOnce
      ? this.use(question.origin, question.permissions) : [];
    const before: number = this.uses;
    if (await this.view?.answerPermissionAsync(question.id, answer) !== true)
      this.removeUnused(added, before);
  }

  private waitForDocument(device: TakenBackDevice): void {
    this.view?.watchDismissal(t => {
      if (t === WebViewDismissal.Click)
        this.waitForDocument(device);
      else if (t === WebViewDismissal.Navigation)
        this.going = [...this.going, device];
    });
  }

  private takeGoing(): readonly TakenBackDevice[] {
    const { going }: PagePermissions = this;
    this.going = [];
    return going;
  }

  // The devices the site didn't have before.
  private use(origin: string, permissions: readonly WebViewPermission[]): readonly WebViewPermission[] {
    this.uses += 1;
    for (const permission of permissions)
      this.lastUses.set(permission, this.uses);
    const kept: readonly WebViewPermission[] = this.site === origin ? this.devices() : [];
    const added: readonly WebViewPermission[] = PagePermissions.DEVICES.filter(t => permissions.includes(t) && !kept.includes(t));
    if (added.length > 0) {
      this.site = origin;
      this.setDevices(PagePermissions.DEVICES.filter(t => kept.includes(t) || added.includes(t)));
    }
    return added;
  }

  // Leaves the devices that were let or used again since.
  private removeUnused(permissions: readonly WebViewPermission[], since: number): void {
    const unused: readonly WebViewPermission[] = permissions.filter(t => (this.lastUses.get(t) ?? 0) <= since);
    if (this.devices().some(t => unused.includes(t)))
      this.setDevices(this.devices().filter(t => !unused.includes(t)));
  }

  private leave(): void {
    this.site = null;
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
