/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PaneController } from "./pane-controller.ts";

// What the Reload of a tab that waits for the person waits for in turn, false once something newer took its place.
export class WaitingReloads {
  private static readonly starts: WeakMap<PaneController, () => Promise<boolean>> = new WeakMap<PaneController, () => Promise<boolean>>();

  public static listen(controller: PaneController, start: () => Promise<boolean>): void {
    WaitingReloads.starts.set(controller, start);
  }

  public static start(controller: PaneController): Promise<boolean> | null {
    return WaitingReloads.starts.get(controller)?.() ?? null;
  }
}
