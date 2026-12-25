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
import { PagePdfException } from "../../src/exceptions/page-pdf.exception.ts";

describe("PagePdfException", () => {
  it("keeps its facts and its message", () => {
    const exception: PagePdfException = new PagePdfException();

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("PagePdfException");
    expect(exception.message).toBe("This page is a PDF, and you can't read it here or download it from this tab. Ask the person for what you need from it.");
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Refused,
      "This page is a PDF, and you can't read it here or download it from this tab. Ask the person for what you need from it.", "browser.pagePdf"));
  });
});
