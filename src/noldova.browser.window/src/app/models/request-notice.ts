/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PaneController } from "../services/pane-controller.ts";

export class RequestNotice {
  private static made: number = 0;

  // Its own number, by which the window tells it from every other notice, even one that says the same.
  public readonly id: number;
  public readonly glyph: string;
  public readonly message: string;
  public readonly action: string | null;
  // The address or origin its action is for, empty when it has none, and the tab it stands in.
  public readonly target: string;
  public readonly tab: PaneController;

  public constructor(glyph: string, message: string, action: string | null, target: string, tab: PaneController) {
    RequestNotice.made += 1;
    this.id = RequestNotice.made;
    this.glyph = glyph;
    this.message = message;
    this.action = action;
    this.target = target;
    this.tab = tab;
  }

  // Whether both say and offer the same in the same tab, so a press on one is meant for the other too.
  public isSame(other: RequestNotice): boolean {
    return this.glyph === other.glyph && this.message === other.message && this.action === other.action && this.target === other.target && this.tab === other.tab;
  }
}
