/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolFailure, ToolFailureCode } from "@noldova/desktop.runtime";
import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { CallFailureException } from "../../src/exceptions/call-failure.exception.ts";
import { SiteNotSharedException } from "../../src/exceptions/site-not-shared.exception.ts";

describe("SiteNotSharedException", () => {
  it("keeps its facts and its message", () => {
    const exception: SiteNotSharedException = new SiteNotSharedException("https://mail.test:8443");

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("SiteNotSharedException");
    expect(exception.message).toBe("The person didn't let this session use mail.test:8443 with their sign-ins in this tab, so nothing was done.");
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable,
      "The person didn't let this session use mail.test:8443 with their sign-ins in this tab, so nothing was done.", "browser.siteNotShared"));
  });
});
