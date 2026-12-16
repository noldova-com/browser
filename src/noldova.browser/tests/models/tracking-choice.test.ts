/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState } from "@noldova/browser.protocol";
import { WebViewPrivacy, WebViewReferrer, WebViewThirdPartyCookies } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { TrackingChoice } from "../../src/models/tracking-choice.ts";

describe("TrackingChoice", () => {
  it.each([
    [true, "https://news.example/", BlockingState.On, true],
    [true, "https://www.shop.example/a", BlockingState.SiteOff, false],
    [true, "https://shop.example./", BlockingState.On, true],
    [false, "https://news.example/", BlockingState.Off, false],
    [false, "https://shop.example/", BlockingState.Off, false]
  ])("with the setting %s, says of %s that it is %s there, and whether tracking is stopped: %s", (isOn, url, state, stops) => {
    const choice: TrackingChoice = new TrackingChoice(isOn, ["shop.example"]);

    expect([choice.stateOf(url), choice.stops(url)]).toEqual([state, stops]);
  });

  it("describes itself to Noldova Desktop with the sites left out, and as no privacy at all when it is off", () => {
    expect([new TrackingChoice(true, ["shop.example"]).describe(), new TrackingChoice(false, ["shop.example"]).describe(), TrackingChoice.none.describe()])
      .toEqual([new WebViewPrivacy(WebViewThirdPartyCookies.Block, WebViewReferrer.OriginAcrossOrigins, false, true, ["shop.example"]), new WebViewPrivacy(), new WebViewPrivacy()]);
  });
});
