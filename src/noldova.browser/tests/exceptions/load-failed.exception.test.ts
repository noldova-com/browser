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
import { LoadFailedException } from "../../src/exceptions/load-failed.exception.ts";

describe("LoadFailedException", () => {
  it("keeps the engine's description and names it in its message", () => {
    const exception: LoadFailedException = new LoadFailedException("ERR_CONNECTION_REFUSED");

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect([exception.name, exception.description]).toEqual(["LoadFailedException", "ERR_CONNECTION_REFUSED"]);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable,
      "The page failed to load with ERR_CONNECTION_REFUSED, so the view shows the engine's error page; check the address, or try again later.",
      "browser.loadFailed"));
  });

  it("says only that the page failed to load when the engine's description didn't come", () => {
    expect(new LoadFailedException(null).message)
      .toBe("The page failed to load, so the view shows the engine's error page; check the address, or try again later.");
  });
});
