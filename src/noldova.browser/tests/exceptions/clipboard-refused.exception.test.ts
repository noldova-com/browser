/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { ToolFailure, ToolFailureCode, WebViewFailureException } from "@noldova/desktop.runtime";
import { describe, expect, it } from "vitest";

import { BrowserRuntimeException } from "../../src/exceptions/browser-runtime.exception.ts";
import { CallFailureException } from "../../src/exceptions/call-failure.exception.ts";
import { ClipboardRefusedException } from "../../src/exceptions/clipboard-refused.exception.ts";

const relayed: WebViewFailureException = new WebViewFailureException(new WebViewFailure(WebViewFailureKind.Crashed));

describe("ClipboardRefusedException", () => {
  it("keeps its facts and its message", () => {
    const exception: ClipboardRefusedException = new ClipboardRefusedException(relayed);

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("ClipboardRefusedException");
    expect(exception.message).toBe("An agent's key or click doesn't use the person's clipboard. Type the text instead, or click with the left button.");
    expect(exception.cause).toBe(relayed);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Refused, "An agent's key or click doesn't use the person's clipboard. Type the text instead, or click with the left button.", "browser.clipboardRefused"));
  });
});
