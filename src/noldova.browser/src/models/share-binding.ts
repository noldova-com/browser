/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolSession } from "@noldova/desktop.runtime";

import type { ShareTarget } from "./share-target.ts";

export class ShareBinding {
  public readonly session: ToolSession;
  public readonly target: ShareTarget;

  public constructor(session: ToolSession, target: ShareTarget) {
    this.session = session;
    this.target = target;
  }
}
