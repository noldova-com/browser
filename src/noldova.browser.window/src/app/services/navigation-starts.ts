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
  private static readonly loads: WeakMap<PaneController, number> = new WeakMap<PaneController, number>();
  private static readonly goingOn: WeakSet<PaneController> = new WeakSet<PaneController>();

  public static listen(controller: PaneController, listener: () => void): () => void {
    const listeners: Set<() => void> = NavigationStarts.listeners.get(controller) ?? new Set<() => void>();
    listeners.add(listener);
    NavigationStarts.listeners.set(controller, listeners);
    return () => listeners.delete(listener);
  }

  // Something was asked of the pane now. The answer says whether nothing newer was since, for what starts only once it waited for an answer. What
  // goes on with something asked for earlier keeps that one's turn.
  public static take(controller: PaneController): () => boolean {
    if (!NavigationStarts.goingOn.has(controller))
      NavigationStarts.turns.set(controller, NavigationStarts.turnOf(controller) + 1);
    return NavigationStarts.watch(controller);
  }

  // Whether nothing newer was asked of the pane since now.
  public static watch(controller: PaneController): () => boolean {
    const turn: number = NavigationStarts.turnOf(controller);
    return () => NavigationStarts.turnOf(controller) === turn;
  }

  // A load starts in the pane, which is that of the latest that was asked of it: Noldova Desktop drops the load of an older one for it.
  public static noteLoad(controller: PaneController): void {
    NavigationStarts.loads.set(controller, NavigationStarts.turnOf(controller));
  }

  // Whether a load started since something was last asked of the pane.
  public static hasLoaded(controller: PaneController): boolean {
    return NavigationStarts.loads.get(controller) === NavigationStarts.turnOf(controller);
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
