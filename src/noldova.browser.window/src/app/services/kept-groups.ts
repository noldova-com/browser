/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";

import { BrowserEvents, BrowserMethods, ClosedPageRequest, KeepTabGroupRequest, type KeptTabGroup, KeptTabGroupListing } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// The groups of tabs the person closed, the last one first, as the runtime part keeps them for all windows.
export class KeptGroups {
  private readonly context: IWindowPartContext;
  private readonly stops: readonly (() => void)[];
  private readonly kept: WritableSignal<readonly KeptTabGroup[]> = signal([]);
  private readonly back: WritableSignal<ReadonlySet<string>> = signal(new Set<string>());
  private serial: number = 0;
  private latest: Promise<void> = Promise.resolve();

  public readonly groups: Signal<readonly KeptTabGroup[]> = this.kept.asReadonly();
  // The ids of the deleted groups that can still come back.
  public readonly restorable: Signal<ReadonlySet<string>> = this.back.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.stops = [
      context.onEvent(BrowserEvents.tabGroupsChanged, () => void this.readAsync()),
      context.onTabGroupClosing(Resources.pageDocument, ({ name, color, instances }) =>
        void this.runAsync(BrowserMethods.keepTabGroup, new KeepTabGroupRequest(name, color, instances).toJson()))
    ];
    void this.readAsync();
  }

  public close(): void {
    this.serial++;
    for (const stop of this.stops)
      stop();
  }

  public async takeAsync(id: string): Promise<KeptTabGroup | null> {
    return PageAnswers.readTabGroup(await this.context.requestAsync(BrowserMethods.reopenTabGroup, new ClosedPageRequest(id).toJson()));
  }

  // This window has the group's tabs, so the runtime part keeps the group no longer. Until then it answers the same tabs again.
  public finishAsync(id: string): Promise<void> {
    return this.runAsync(BrowserMethods.finishTabGroup, new ClosedPageRequest(id).toJson());
  }

  public deleteAsync(id: string): Promise<void> {
    return this.changeAsync(BrowserMethods.deleteTabGroup, id);
  }

  public restoreAsync(id: string): Promise<void> {
    return this.changeAsync(BrowserMethods.restoreTabGroup, id);
  }

  // Ends once the groups are read again, also when it failed, so what the window shows says what became of the group.
  private async changeAsync(method: string, id: string): Promise<void> {
    try {
      await this.context.requestAsync(method, new ClosedPageRequest(id).toJson());
    }
    finally {
      await this.readAsync();
    }
  }

  // Ends with the newest answer, also when the groups change meanwhile.
  public async readAsync(): Promise<void> {
    this.latest = this.readOnceAsync();
    let read: Promise<void>;
    do {
      read = this.latest;
      await read;
    } while (read !== this.latest);
  }

  private async readOnceAsync(): Promise<void> {
    const serial: number = ++this.serial;
    let listing: KeptTabGroupListing = new KeptTabGroupListing([]);
    try {
      listing = PageAnswers.readTabGroups(await this.context.requestAsync(BrowserMethods.readTabGroups, null));
    }
    catch (error) {
      this.context.log(Resources.formatClosedGroupsNotRead(error));
    }
    if (serial !== this.serial)
      return;
    this.kept.set(listing.groups);
    this.back.set(new Set<string>(listing.restorable));
  }

  private async runAsync(method: string, payload: Parameters<IWindowPartContext["requestAsync"]>[1]): Promise<void> {
    try {
      await this.context.requestAsync(method, payload);
    }
    catch (error) {
      this.context.log(Resources.formatGroupNotKept(error));
    }
  }
}
