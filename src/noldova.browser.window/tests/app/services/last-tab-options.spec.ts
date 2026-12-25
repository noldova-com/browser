/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { LastTabOptions } from "../../../src/app/services/last-tab-options.ts";

describe("LastTabOptions", () => {
  it("offers to close the window first in an app that is a browser, and not in another app", () => {
    const [browser, other] = [true, false].map(t => LastTabOptions.of(t).map(u => [u.value, u.title]));

    expect(browser).toEqual([["CloseWindow", "Close the window"], ["NoTab", "Show no tab"], ["NewTab", "Open a new tab"]]);
    expect(other).toEqual([["NoTab", "Show no tab"], ["NewTab", "Open a new tab"]]);
  });
});
