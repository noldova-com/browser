/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Visit } from "./visit.ts";
import type { VisitStart } from "./visit-start.ts";

// What the history knows of one tab of the person's own while its view is open.
export class WatchedTab {
  public readonly instance: string;
  // Whether the view opened under the watch and has shown no page yet, so no load of it can have gone unseen but by coming too early.
  public isNew: boolean;
  // Whether a page opened the tab by itself, and whether the person opened it at an address of their choice. Each until the first page shows,
  // which one that fails to load doesn't.
  public isOpenedByPage: boolean;
  public isOpenedByPerson: boolean;
  // Whether the tab showed a page, in this view or before a restart.
  public hasShown: boolean;
  public frameId: string | null = null;
  public start: VisitStart | null = null;
  // The address the page asked to go to, and the one whose link the person pressed, until the load begins.
  public asked: string | null = null;
  public pressed: string | null = null;
  // The hold count under which the shown document was loaded as the person's, or null for a document that doesn't count.
  public holdCount: number | null = null;
  public shownUrl: string | null = null;
  // The entry the tab's page stands for, which a title or a move of the page changes.
  public entry: Visit | null = null;
  public isSteppingInDocument: boolean = false;
  public title: string = "";
  public titledUrl: string | null = null;
  // The visit that a move within the page adds once it settled, or null when none waits.
  public waitingVisit: Visit | null = null;
  private waiting: NodeJS.Timeout | null = null;

  public constructor(instance: string, isNew: boolean, isOpenedByPage: boolean, isRestored: boolean) {
    this.instance = instance;
    this.isNew = isNew;
    this.isOpenedByPage = isOpenedByPage;
    this.isOpenedByPerson = isNew && !isOpenedByPage && !isRestored;
    this.hasShown = !isNew || isRestored;
  }

  public endOpening(): void {
    this.isOpenedByPage = false;
    this.isOpenedByPerson = false;
    this.hasShown = true;
  }

  public waitFor(visit: Visit, milliseconds: number, act: () => void): void {
    this.stopWaiting();
    this.waitingVisit = visit;
    this.waiting = setTimeout(() => {
      this.stopWaiting();
      act();
    }, milliseconds);
    this.waiting.unref();
  }

  public stopWaiting(): void {
    if (!Object.isNull(this.waiting))
      clearTimeout(this.waiting);
    this.waiting = null;
    this.waitingVisit = null;
  }
}
