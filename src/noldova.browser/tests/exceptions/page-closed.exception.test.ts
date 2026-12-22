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
import { PageClosedException } from "../../src/exceptions/page-closed.exception.ts";

describe("PageClosedException", () => {
  it("keeps its cause, and says that the page closed during the call with a code of its own", () => {
    const cause: Error = new Error("inner");
    const exception: PageClosedException = new PageClosedException(cause);

    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect([exception.name, exception.cause, new PageClosedException().cause]).toEqual(["PageClosedException", cause, undefined]);
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable, "The page was closed during the call.", "browser.pageClosed"));
  });
});
