/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ViewEventKind } from "../enums/view-event-kind.ts";
import type { PaneHearing } from "../services/pane-hearing.ts";
import type { PaneStatus } from "./pane-status.ts";
import { ViewEvent } from "./view-event.ts";

export class ViewZoomEvent extends ViewEvent {
  public readonly kind: typeof ViewEventKind.Zoom;
  public readonly factor: number;
  public readonly isBySite: boolean;

  public constructor(factor: number, isBySite: boolean = false) {
    super();
    this.kind = ViewEventKind.Zoom;
    this.factor = factor;
    this.isBySite = isBySite;
  }

  public applyTo(status: PaneStatus): PaneStatus {
    return status;
  }

  public followIn(hearing: PaneHearing): void {
    hearing.hearZoom(this.factor, this.isBySite);
  }
}
