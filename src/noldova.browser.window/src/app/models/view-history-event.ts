/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewAction } from "@noldova/desktop.protocol";

import { ViewEventKind } from "../enums/view-event-kind.ts";
import type { PaneHearing } from "../services/pane-hearing.ts";
import type { PaneStatus } from "./pane-status.ts";
import { ViewEvent } from "./view-event.ts";

export class ViewHistoryEvent extends ViewEvent {
  public readonly kind: typeof ViewEventKind.History;
  public readonly action: WebViewAction.Back | WebViewAction.Forward;

  public constructor(action: WebViewAction.Back | WebViewAction.Forward) {
    super();
    this.kind = ViewEventKind.History;
    this.action = action;
  }

  public applyTo(status: PaneStatus): PaneStatus {
    return status;
  }

  public followIn(hearing: PaneHearing): void {
    hearing.moveInHistory(this);
  }
}
