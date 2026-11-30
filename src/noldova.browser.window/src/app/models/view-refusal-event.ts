/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AddressLimits } from "@noldova/browser.protocol";

import { PaneState } from "../enums/pane-state.ts";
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

  public constructor(address: string, origin: string, isRedirect: boolean, isFromPress: boolean = false) {
    super();
    this.kind = ViewEventKind.NavigationRefused;
    this.address = address;
    this.origin = origin;
    this.isRedirect = isRedirect;
    this.isFromPress = isFromPress;
  }

  public applyTo(status: PaneStatus): PaneStatus {
    const isBeforeItsLoad: boolean = status.state !== PaneState.Loading;
    return status.refuse(this.origin, isBeforeItsLoad, this.address, this.mayBeUnlisted());
  }

  public followIn(hearing: PaneHearing): void {
    hearing.refuse(this);
  }

  // Noldova Desktop also refuses a page's address with a username or password, or past the address limit, whatever the site list says.
  private mayBeUnlisted(): boolean {
    const parsed: URL | null = URL.parse(this.address);
    return this.address.length <= AddressLimits.maximumUrlLength && parsed !== null && parsed.username === "" && parsed.password === "";
  }
}
