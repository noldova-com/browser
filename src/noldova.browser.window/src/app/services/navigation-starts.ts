/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewNavigation } from "@noldova/desktop.protocol";

import type { PaneController } from "./pane-controller.ts";

export class NavigationStarts {
  private static readonly listeners: WeakMap<PaneController, Set<() => void>> = new WeakMap<PaneController, Set<() => void>>();
  private static readonly turns: WeakMap<PaneController, number> = new WeakMap<PaneController, number>();
  private static readonly requests: WeakMap<PaneController, number> = new WeakMap<PaneController, number>();
  private static readonly touched: WeakSet<PaneController> = new WeakSet<PaneController>();
  private static readonly goingOn: WeakSet<PaneController> = new WeakSet<PaneController>();
  private static readonly rules: WeakMap<PaneController, (isLatest: boolean) => boolean> = new WeakMap<PaneController, (isLatest: boolean) => boolean>();

  public static listen(controller: PaneController, listener: () => void): () => void {
    const listeners: Set<() => void> = NavigationStarts.listeners.get(controller) ?? new Set<() => void>();
    listeners.add(listener);
    NavigationStarts.listeners.set(controller, listeners);
    return () => listeners.delete(listener);
  }

  // Something was asked of the pane now. The answer says whether it may still start once it waited for an answer: whether nothing newer was asked
  // since, or what its own rule says. What goes on with something asked for earlier keeps that one's turn.
  public static take(controller: PaneController): () => boolean {
    const mayGoOn: ((isLatest: boolean) => boolean) | undefined = NavigationStarts.rules.get(controller);
    NavigationStarts.touched.add(controller);
    if (!NavigationStarts.goingOn.has(controller)) {
      NavigationStarts.advance(NavigationStarts.turns, controller);
      if (Object.isUndefined(mayGoOn))
        NavigationStarts.advance(NavigationStarts.requests, controller);
    }
    const isLatest: () => boolean = NavigationStarts.watch(NavigationStarts.turns, controller);
    return Object.isUndefined(mayGoOn) ? isLatest : () => mayGoOn(isLatest());
  }

  // Whether the person asked for no other page since now. What starts by a rule of its own, such as a setting's reload, isn't asked for by them.
  public static watchRequests(controller: PaneController): () => boolean {
    return NavigationStarts.watch(NavigationStarts.requests, controller);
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

  // Starts a navigation whose own rule says, once it waited, whether it still goes on, told whether it is the latest.
  public static startBy(controller: PaneController, mayGoOn: (isLatest: boolean) => boolean, start: () => Promise<WebViewNavigation>): Promise<WebViewNavigation> {
    NavigationStarts.rules.set(controller, mayGoOn);
    try {
      return start();
    }
    finally {
      NavigationStarts.rules.delete(controller);
    }
  }

  // Whether nobody ever asked anything of the pane: from the first address on it is in use, also before its load shows and once that ended empty.
  public static isUntouched(controller: PaneController): boolean {
    return !NavigationStarts.touched.has(controller);
  }

  // A navigation starts in the pane, also one that takes no turn, such as the first page of a tab's copy.
  public static tell(controller: PaneController): void {
    NavigationStarts.touched.add(controller);
    for (const listener of [...NavigationStarts.listeners.get(controller) ?? []])
      listener();
  }

  public static forget(controller: PaneController): void {
    NavigationStarts.listeners.delete(controller);
  }

  private static advance(counts: WeakMap<PaneController, number>, controller: PaneController): void {
    counts.set(controller, (counts.get(controller) ?? 0) + 1);
  }

  private static watch(counts: WeakMap<PaneController, number>, controller: PaneController): () => boolean {
    const count: number | undefined = counts.get(controller);
    return () => counts.get(controller) === count;
  }
}
