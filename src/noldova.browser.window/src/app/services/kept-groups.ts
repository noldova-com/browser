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
  private latest: Promise<boolean> = Promise.resolve(false);
  // The groups deleted here, for when one comes back and the groups can't be read again.
  private readonly deleted: Map<string, KeptTabGroup> = new Map<string, KeptTabGroup>();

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
    const group: KeptTabGroup | undefined = this.kept().find(t => t.id === id);
    if (!Object.isUndefined(group))
      this.deleted.set(id, group);
    return this.changeAsync(BrowserMethods.deleteTabGroup, id, () => {
      this.kept.update(t => t.filter(u => u.id !== id));
      this.back.update(t => new Set<string>([...t, id]));
    });
  }

  public restoreAsync(id: string): Promise<void> {
    return this.changeAsync(BrowserMethods.restoreTabGroup, id, () => {
      const group: KeptTabGroup | undefined = this.deleted.get(id);
      if (!Object.isUndefined(group))
        this.kept.update(t => [...t.filter(u => u.id !== id), group].sort((a, b) => b.keptAt - a.keptAt));
      this.back.update(t => new Set<string>([...t].filter(u => u !== id)));
    });
  }

  // Ends once the groups are read again, also when it failed, so what the window shows says what became of the group. When a change worked and only
  // the groups can't be read, the change itself is applied to those read last.
  private async changeAsync(method: string, id: string, apply: () => void): Promise<void> {
    let isChanged: boolean = false;
    try {
      await this.context.requestAsync(method, new ClosedPageRequest(id).toJson());
      isChanged = true;
    }
    finally {
      if (!await this.readAsync() && isChanged)
        apply();
    }
  }

  // Ends with the newest answer, also when the groups change meanwhile, and says whether the groups were read. When they weren't, those read last stay,
  // so a failed read hides none that is still kept or can still come back.
  public async readAsync(): Promise<boolean> {
    this.latest = this.readOnceAsync();
    let read: Promise<boolean>;
    let isRead: boolean;
    do {
      read = this.latest;
      isRead = await read;
    } while (read !== this.latest);
    return isRead;
  }

  private async readOnceAsync(): Promise<boolean> {
    const serial: number = ++this.serial;
    let listing: KeptTabGroupListing;
    try {
      listing = PageAnswers.readTabGroups(await this.context.requestAsync(BrowserMethods.readTabGroups, null));
    }
    catch (error) {
      this.context.log(Resources.formatClosedGroupsNotRead(error));
      return false;
    }
    if (serial === this.serial) {
      this.kept.set(listing.groups);
      this.back.set(new Set<string>(listing.restorable));
      for (const id of [...this.deleted.keys()].filter(t => !this.back().has(t) && !listing.groups.some(u => u.id === t)))
        this.deleted.delete(id);
    }
    return true;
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
