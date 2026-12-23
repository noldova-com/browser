/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageAction } from "@noldova/browser.protocol";

import type { JsonObject } from "../types/json-value.ts";
import { PageActivity } from "./page-activity.ts";
import type { SessionPage } from "./session-page.ts";

// Each page's control by an agent, and the agents' turns the person took a page from. A page's calls run one at a time, so a page has one control.
export class PageStops {
  private static readonly MOVING: ReadonlySet<PageAction> = new Set<PageAction>([PageAction.Navigating, PageAction.Clicking, PageAction.Typing, PageAction.PressingKey]);

  private readonly controls: Map<string, PageActivity> = new Map<string, PageActivity>();
  private readonly last: Map<string, string> = new Map<string, string>();
  private readonly scopes: Map<string, string> = new Map<string, string>();
  // The sessions the person took each page from. Each refuses the page to every session of its scope, since a turn may hold several of them.
  private readonly takenOver: Map<string, Set<string>> = new Map<string, Set<string>>();
  // The sessions the person shared a page with after taking it from another session.
  private readonly givenBack: Map<string, Set<string>> = new Map<string, Set<string>>();
  private readonly stopped: Map<string, number> = new Map<string, number>();
  private readonly begun: Map<string, number> = new Map<string, number>();
  private readonly publish: (payload: JsonObject) => void;
  private readonly release: (viewId: string) => void;
  // The pages whose hold on the workspace's sites ends with the call that still runs there.
  private readonly freeing: Set<string> = new Set<string>();
  private readonly freed: (instance: string) => void;

  // Release hears each control's end with the view it marked, as the view stops being controlled. Freed hears that the person has the page
  // back, once no call of the agent runs there.
  public constructor(publish: (payload: JsonObject) => void, release: (viewId: string) => void, freed: (instance: string) => void) {
    this.publish = publish;
    this.release = release;
    this.freed = freed;
  }

  // Whether the action can move a page or act in it, rather than only read it.
  public static isMoving(action: PageAction): boolean {
    return PageStops.MOVING.has(action);
  }

  private static keep(kept: Map<string, Set<string>>, instance: string, session: string): void {
    kept.set(instance, (kept.get(instance) ?? new Set<string>()).add(session));
  }

  public generationOf(instance: string): number {
    return this.stopped.get(instance) ?? 0;
  }

  public movesOn(instance: string): number {
    return this.begun.get(instance) ?? 0;
  }

  public activities(): JsonObject[] {
    return [...this.controls.values()].map(t => t.toPayload());
  }

  public controlsView(viewId: string): boolean {
    return [...this.controls.values()].some(t => t.viewId === viewId || t.markedViewId === viewId);
  }

  public isTakenOver(instance: string, session: string, scope: string): boolean {
    return [...this.takenOver.get(instance) ?? []].some(t => this.scopes.get(t) === scope) && this.givenBack.get(instance)?.has(session) !== true;
  }

  // Starts a call on the page: the session's control goes on, and another session's control of the page ends.
  public begin(page: SessionPage, session: string, scope: string, action: PageAction, callSignal: AbortSignal): PageActivity {
    this.last.set(page.instance, session);
    this.scopes.set(session, scope);
    if (PageStops.isMoving(action))
      this.begun.set(page.instance, this.movesOn(page.instance) + 1);
    const control: PageActivity | undefined = this.controls.get(page.instance);
    if (control?.session === session) {
      control.begin(page, action, callSignal);
      return control;
    }
    if (control !== undefined)
      this.end(control);
    const started: PageActivity = new PageActivity(page, session, action, callSignal, this.publish);
    this.controls.set(page.instance, started);
    return started;
  }

  public finish(control: PageActivity): void {
    if (control.isOver)
      this.end(control);
    else
      control.rest();
    if (this.freeing.delete(control.instance))
      this.freed(control.instance);
  }

  public stopShare(instance: string, session: string | null): void {
    if (Object.isNull(session)) {
      this.stop(instance, false);
      return;
    }
    const control: PageActivity | undefined = this.controls.get(instance);
    if (control?.session === session) {
      control.stop();
      this.endIdle(control);
    }
  }

  public stop(instance: string, isTakingOver: boolean): void {
    this.stopped.set(instance, this.generationOf(instance) + 1);
    const control: PageActivity | undefined = this.controls.get(instance);
    if (control !== undefined) {
      control.stop();
      this.endIdle(control);
    }
    const session: string | undefined = this.last.get(instance);
    if (!isTakingOver || session === undefined)
      return;
    this.givenBack.delete(instance);
    PageStops.keep(this.takenOver, instance, session);
  }

  // The person shares the page with the session again, which takes the page back from them only by a new take over.
  public giveBack(instance: string, session: string): void {
    if (this.takenOver.has(instance))
      PageStops.keep(this.givenBack, instance, session);
  }

  // The page closed: its control ends, at once or with its running call, which the close ends.
  public close(instance: string): void {
    const control: PageActivity | undefined = this.controls.get(instance);
    if (control === undefined)
      return;
    control.close();
    this.endIdle(control);
  }

  public isCalled(instance: string): boolean {
    return this.controls.get(instance)?.isCalling === true;
  }

  // The person has the page back, so its hold on the workspace's sites ends, or once the call that still runs there does. Only an act of the
  // person's comes here: a session's end, another session's call or the end of a share the person didn't end leaves the hold.
  public free(instance: string): void {
    if (this.isCalled(instance))
      this.freeing.add(instance);
    else
      this.freed(instance);
  }

  // A view closed: the call that runs in it ends, and a resting control stays, since the window may open the page again in another view.
  public closeView(viewId: string): void {
    for (const control of this.controls.values())
      if (control.viewId === viewId && control.isCalling)
        control.close();
  }

  public endSession(session: string): void {
    for (const control of [...this.controls.values()])
      if (control.session === session) {
        control.release();
        this.endIdle(control);
      }
    for (const kept of [this.takenOver, this.givenBack])
      for (const [instance, sessions] of kept) {
        sessions.delete(session);
        if (sessions.size === 0)
          kept.delete(instance);
      }
    this.scopes.delete(session);
    for (const [instance, last] of this.last)
      if (last === session)
        this.last.delete(instance);
  }

  private endIdle(control: PageActivity): void {
    if (!control.isCalling)
      this.end(control);
  }

  private end(control: PageActivity): void {
    this.controls.delete(control.instance);
    control[Symbol.dispose]();
    const marked: string | null = control.markedViewId;
    if (marked !== null)
      this.release(marked);
  }
}
