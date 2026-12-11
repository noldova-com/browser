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
import { FrameNotSharedException } from "../../src/exceptions/frame-not-shared.exception.ts";

const MESSAGE: string = "The page holds frames from sites the person hasn't allowed in this tab, ads.test and mail.test:8443, which a screenshot would show, "
  + "so none was taken; read the page with browser_snapshot.";

describe("FrameNotSharedException", () => {
  it("keeps its facts and its message, naming each frame's site by its host", () => {
    const exception: FrameNotSharedException = new FrameNotSharedException(["https://ads.test", "https://mail.test:8443"]);

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("FrameNotSharedException");
    expect(exception.message).toBe(MESSAGE);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable, MESSAGE, "browser.frameNotShared"));
  });
});
