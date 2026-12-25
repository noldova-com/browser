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

import { CallFailureException } from "../../src/exceptions/call-failure.exception.ts";
import { UnsavedPdfException } from "../../src/exceptions/unsaved-pdf.exception.ts";

describe("UnsavedPdfException", () => {
  it("keeps its cause and gives the agent Noldova Desktop's reason alone", () => {
    const cause: WebViewFailureException = new WebViewFailureException(new WebViewFailure(WebViewFailureKind.UnsavedPdf, null, "Ask the person to save it."));
    const exception: UnsavedPdfException = new UnsavedPdfException(cause);

    expect(exception).toBeInstanceOf(CallFailureException);
    expect([exception.name, exception.cause]).toEqual(["UnsavedPdfException", cause]);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Refused, "Ask the person to save it.", "browser.unsavedPdf"));
  });
});
