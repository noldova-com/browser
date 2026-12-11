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
import { TabNotSharedException } from "../../src/exceptions/tab-not-shared.exception.ts";

describe("TabNotSharedException", () => {
  it("keeps its facts and its message", () => {
    const exception: TabNotSharedException = new TabNotSharedException();

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("TabNotSharedException");
    expect(exception.message).toBe(
      "That tab isn't shared with this session, or the person stopped sharing it; list the pages this session can use with browser_tabs.");
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable,
      "That tab isn't shared with this session, or the person stopped sharing it; list the pages this session can use with browser_tabs.",
      "browser.notShared"));
  });
});
