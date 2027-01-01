/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";
import { PaneState } from "../enums/pane-state.ts";
import { RefusalCause } from "../enums/refusal-cause.ts";
import { ViewEventKind } from "../enums/view-event-kind.ts";
import type { PaneHearing } from "../services/pane-hearing.ts";
import type { PaneStatus } from "./pane-status.ts";
import { ViewEvent } from "./view-event.ts";

export class ViewRefusalEvent extends ViewEvent {
  public readonly kind: typeof ViewEventKind.NavigationRefused;
  public readonly address: string;
  public readonly origin: string;
  public readonly isRedirect: boolean;
  public readonly isFromPress: boolean;
  public readonly isUnreachable: boolean;
  public readonly isAppPort: boolean;

  public constructor(address: string, origin: string, isRedirect: boolean, isFromPress: boolean = false, isUnreachable: boolean = false,
    isAppPort: boolean = false) {
    super();
    this.kind = ViewEventKind.NavigationRefused;
    this.address = address;
    this.origin = origin;
    this.isRedirect = isRedirect;
    this.isFromPress = isFromPress;
    this.isUnreachable = isUnreachable;
    this.isAppPort = isAppPort;
  }

  public applyTo(status: PaneStatus, keepsToList: boolean = true): PaneStatus {
    // A page that goes to another app's link by itself stays as it is.
    if (!this.isRedirect && !this.isFromPress && Resources.isAppLink(this.address))
      return status;
    const isBeforeItsLoad: boolean = status.state !== PaneState.Loading;
    return status.refuse(this.origin, isBeforeItsLoad, this.address, this.isAppPort ? RefusalCause.AppPort
      : Resources.refusalCauseOf(this.address, keepsToList && !this.isUnreachable));
  }

  public followIn(hearing: PaneHearing): void {
    hearing.refuse(this);
  }
}
