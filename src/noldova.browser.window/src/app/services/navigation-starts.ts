/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PaneController } from "./pane-controller.ts";

export class NavigationStarts {
  private static readonly listeners: WeakMap<PaneController, Set<() => void>> = new WeakMap<PaneController, Set<() => void>>();
  private static readonly turns: WeakMap<PaneController, number> = new WeakMap<PaneController, number>();
  private static readonly waits: WeakMap<PaneController, number> = new WeakMap<PaneController, number>();

  public static listen(controller: PaneController, listener: () => void): () => void {
    const listeners: Set<() => void> = NavigationStarts.listeners.get(controller) ?? new Set<() => void>();
    listeners.add(listener);
    NavigationStarts.listeners.set(controller, listeners);
    return () => listeners.delete(listener);
  }

  // Something was asked of the pane now. The answer says whether nothing newer was since, for what starts only once it waited for an answer.
  public static take(controller: PaneController): () => boolean {
    NavigationStarts.turns.set(controller, NavigationStarts.turnOf(controller) + 1);
    return NavigationStarts.watch(controller);
  }

  // Whether nothing newer was asked of the pane since now, for what is no navigation of the person's own.
  public static watch(controller: PaneController): () => boolean {
    const turn: number = NavigationStarts.turnOf(controller);
    return () => NavigationStarts.turnOf(controller) === turn;
  }

  // Takes the turn of a navigation that starts only once it waited for an answer.
  public static wait(controller: PaneController): () => boolean {
    const isLatest: () => boolean = NavigationStarts.take(controller);
    NavigationStarts.waits.set(controller, NavigationStarts.turnOf(controller));
    return isLatest;
  }

  // Whether the latest that was asked of the pane is a navigation that still waits to start: its start takes a turn of its own.
  public static isWaiting(controller: PaneController): boolean {
    return NavigationStarts.waits.get(controller) === NavigationStarts.turnOf(controller);
  }

  // Whether nobody ever asked anything of the pane: from the first address on it is in use, also before its load shows.
  public static isUntouched(controller: PaneController): boolean {
    return NavigationStarts.turnOf(controller) === 0;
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
