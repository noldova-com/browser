/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewEvent, WebViewEventKind, type WebViewNavigation } from "@noldova/desktop.protocol";

import { PaneState } from "../enums/pane-state.ts";
import { ExpectedPage } from "../models/expected-page.ts";
import type { PaneController } from "./pane-controller.ts";

export class NavigationStarts {
  private static readonly listeners: WeakMap<PaneController, Set<() => void>> = new WeakMap<PaneController, Set<() => void>>();
  private static readonly turns: WeakMap<PaneController, number> = new WeakMap<PaneController, number>();
  private static readonly shown: WeakMap<PaneController, unknown> = new WeakMap<PaneController, unknown>();
  private static readonly expected: WeakMap<PaneController, ExpectedPage> = new WeakMap<PaneController, ExpectedPage>();
  private static readonly goingOn: WeakSet<PaneController> = new WeakSet<PaneController>();
  private static readonly insisting: WeakMap<PaneController, () => boolean> = new WeakMap<PaneController, () => boolean>();

  public static listen(controller: PaneController, listener: () => void): () => void {
    const listeners: Set<() => void> = NavigationStarts.listeners.get(controller) ?? new Set<() => void>();
    listeners.add(listener);
    NavigationStarts.listeners.set(controller, listeners);
    return () => listeners.delete(listener);
  }

  // Something was asked of the pane now. The answer says whether nothing newer was since, for what starts only once it waited for an answer. What
  // goes on with something asked for earlier keeps that one's turn, and is never the latest itself.
  public static take(controller: PaneController): () => boolean {
    if (NavigationStarts.goingOn.has(controller))
      return () => false;
    NavigationStarts.turns.set(controller, NavigationStarts.turnOf(controller) + 1);
    const isLatest: () => boolean = NavigationStarts.watch(controller);
    const mustGoOn: (() => boolean) | undefined = NavigationStarts.insisting.get(controller);
    return Object.isUndefined(mustGoOn) ? isLatest : () => isLatest() || mustGoOn();
  }

  // Whether nothing newer was asked of the pane since now.
  public static watch(controller: PaneController): () => boolean {
    const turn: number = NavigationStarts.turnOf(controller);
    return () => NavigationStarts.turnOf(controller) === turn;
  }

  // Noldova Desktop answered what was asked for with the number of its load, unless it started none or can't tell.
  public static answer(controller: PaneController, isLatest: () => boolean, { load }: WebViewNavigation): void {
    if (!isLatest() || Object.isNull(load))
      return;
    const page: ExpectedPage = new ExpectedPage(isLatest, load);
    NavigationStarts.expected.set(controller, page);
    // The page may show before the answer comes.
    page.hear(NavigationStarts.shown.get(controller));
  }

  // A state tells which load the page on show came from.
  public static hear(controller: PaneController, event: WebViewEvent): void {
    if (event.kind !== WebViewEventKind.State)
      return;
    NavigationStarts.shown.set(controller, event.details["load"]);
    NavigationStarts.expected.get(controller)?.hear(event.details["load"]);
  }

  // Whether the page of the latest that was asked for has shown and nothing loads. A load that only started meanwhile, such as a script's, isn't it,
  // and a pressed link's page can't be told, since its load has no number and its address may be that of another load or lead on to another.
  public static isOver(controller: PaneController): boolean {
    return controller.status.state !== PaneState.Loading && NavigationStarts.expected.get(controller)?.isReached === true;
  }

  // Starts a navigation that was asked for earlier, so it isn't newer than what was asked for since.
  public static goOn(controller: PaneController, start: () => Promise<WebViewNavigation>): Promise<WebViewNavigation> {
    NavigationStarts.goingOn.add(controller);
    try {
      return start();
    }
    finally {
      NavigationStarts.goingOn.delete(controller);
    }
  }

  // Starts a navigation that nothing newer takes the place of while it must go on.
  public static insist(controller: PaneController, mustGoOn: () => boolean, start: () => Promise<WebViewNavigation>): Promise<WebViewNavigation> {
    NavigationStarts.insisting.set(controller, mustGoOn);
    try {
      return start();
    }
    finally {
      NavigationStarts.insisting.delete(controller);
    }
  }

  public static tell(controller: PaneController): void {
    for (const listener of [...NavigationStarts.listeners.get(controller) ?? []])
      listener();
  }

  public static forget(controller: PaneController): void {
    NavigationStarts.listeners.delete(controller);
  }

  private static turnOf(controller: PaneController): number {
    return NavigationStarts.turns.get(controller) ?? 0;
  }
}
