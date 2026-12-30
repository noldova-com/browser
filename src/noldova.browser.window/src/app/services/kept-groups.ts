/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";

import { BrowserEvents, BrowserMethods, ClosedPageRequest, KeepTabGroupRequest, type KeptTabGroup } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// The groups of tabs the person closed, the last one first, as the runtime part keeps them for all windows.
export class KeptGroups {
  private readonly context: IWindowPartContext;
  private readonly stops: readonly (() => void)[];
  private readonly kept: WritableSignal<readonly KeptTabGroup[]> = signal([]);
  private serial: number = 0;

  public readonly groups: Signal<readonly KeptTabGroup[]> = this.kept.asReadonly();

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

  public async deleteAsync(id: string): Promise<void> {
    await this.context.requestAsync(BrowserMethods.deleteTabGroup, new ClosedPageRequest(id).toJson());
  }

  public async restoreAsync(id: string): Promise<void> {
    await this.context.requestAsync(BrowserMethods.restoreTabGroup, new ClosedPageRequest(id).toJson());
  }

  public async readAsync(): Promise<void> {
    const serial: number = ++this.serial;
    let groups: readonly KeptTabGroup[] = [];
    try {
      groups = PageAnswers.readTabGroups(await this.context.requestAsync(BrowserMethods.readTabGroups, null)).groups;
    }
    catch (error) {
      this.context.log(Resources.formatClosedGroupsNotRead(error));
    }
    if (serial === this.serial)
      this.kept.set(groups);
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
