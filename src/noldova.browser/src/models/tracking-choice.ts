/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState, TrackingSites } from "@noldova/browser.protocol";
import { WebViewPrivacy, WebViewReferrer, WebViewThirdPartyCookies } from "@noldova/desktop.protocol";

// What Settings said at one moment about cross-site tracking.
export class TrackingChoice {
  public static readonly none: TrackingChoice = new TrackingChoice(false, []);

  private readonly isOn: boolean;
  private readonly sites: readonly string[];

  public constructor(isOn: boolean, sites: readonly string[]) {
    this.isOn = isOn;
    this.sites = sites;
  }

  public stops(url: string): boolean {
    return this.stateOf(url) === BlockingState.On;
  }

  public stateOf(url: string): BlockingState {
    if (!this.isOn)
      return BlockingState.Off;
    return TrackingSites.matches(url, this.sites) ? BlockingState.SiteOff : BlockingState.On;
  }

  public describe(): WebViewPrivacy {
    return this.isOn ? new WebViewPrivacy(WebViewThirdPartyCookies.Block, WebViewReferrer.OriginAcrossOrigins, false, true, this.sites) : new WebViewPrivacy();
  }
}
