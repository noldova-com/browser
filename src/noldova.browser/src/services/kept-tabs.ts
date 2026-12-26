/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IModuleLog, type IRuntimeWebViews, ModuleDeactivatedException } from "@noldova/desktop.runtime";

import { HistoryClosedException } from "../exceptions/history-closed.exception.ts";
import { HistoryNotOpenedException } from "../exceptions/history-not-opened.exception.ts";
import type { KeptRemoval } from "../models/kept-removal.ts";
import { Resources } from "../resources.ts";
import type { History } from "./history.ts";

// Takes what the person removed out of what Noldova Desktop keeps of their tabs for the next start: the pages behind Back and Forward, with the text typed there. The
// history notes each removal as it does it, and the note goes only once Noldova Desktop has done its part, so one that a crash cut off is repeated.
export class KeptTabs {
  private readonly webViews: IRuntimeWebViews;
  private readonly history: History;
  private readonly log: IModuleLog;
  private turn: Promise<boolean> = Promise.resolve(true);

  public constructor(webViews: IRuntimeWebViews, history: History, log: IModuleLog) {
    this.webViews = webViews;
    this.history = history;
    this.log = log;
  }

  // Whether nothing the person removed is still kept, so that a tab may come back with its pages. One call after another, so each sees every note made before it.
  public settleAsync(): Promise<boolean> {
    this.turn = this.turn.then(() => this.settleOnceAsync());
    return this.turn;
  }

  private async settleOnceAsync(): Promise<boolean> {
    try {
      const removals: readonly KeptRemoval[] = await this.history.keptRemovalsAsync();
      const last: KeptRemoval | undefined = removals.at(-1);
      if (Object.isUndefined(last))
        return true;
      await this.takeOutAsync(removals);
      await this.history.forgetKeptRemovalsAsync(last.id);
      return true;
    }
    catch (error) {
      // The history's own log line says that its file can't be opened.
      if (!(error instanceof HistoryNotOpenedException || error instanceof HistoryClosedException || error instanceof ModuleDeactivatedException))
        this.log.write(Resources.formatKeptTabsNotCleared(String(error)));
      return false;
    }
  }

  private async takeOutAsync(removals: readonly KeptRemoval[]): Promise<void> {
    if (removals.some(t => t.isOfAll)) {
      await this.webViews.removeKeptEntriesAsync(Resources.linkProfile);
      return;
    }
    for (let index: number = 0; index < removals.length; index += Resources.maximumKeptRemovals) {
      const some: readonly KeptRemoval[] = removals.slice(index, index + Resources.maximumKeptRemovals);
      await this.webViews.removeKeptEntriesAsync(Resources.linkProfile, {
        hosts: [...new Set<string>(some.map(t => t.host).filter(t => !Object.isNull(t)))],
        addresses: [...new Set<string>(some.map(t => t.url).filter(t => !Object.isNull(t)))]
      });
    }
  }
}
