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
import { PagePausedException } from "../../src/exceptions/page-paused.exception.ts";

describe("PagePausedException", () => {
  it("keeps its cause and gives the agent Noldova Desktop's reason alone", () => {
    const cause: WebViewFailureException = new WebViewFailureException(new WebViewFailure(WebViewFailureKind.PagePaused, null, "The person has paused the page."));
    const exception: PagePausedException = new PagePausedException(cause);

    expect(exception).toBeInstanceOf(CallFailureException);
    expect([exception.name, exception.cause]).toEqual(["PagePausedException", cause]);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable, "The person has paused the page.", "browser.pagePaused"));
  });
});
