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
import { NavigationNotOpenedException } from "../../src/exceptions/navigation-not-opened.exception.ts";

describe("NavigationNotOpenedException", () => {
  it("keeps its facts and its message", () => {
    const exception: NavigationNotOpenedException = new NavigationNotOpenedException();

    expect(exception).toBeInstanceOf(CallFailureException);
    expect(exception).toBeInstanceOf(BrowserRuntimeException);
    expect(exception.name).toBe("NavigationNotOpenedException");
    expect(exception.toFailure()).toEqual(new ToolFailure(ToolFailureCode.Unavailable,
      "The navigation ended without a new page, as for a download or an answer with no content, "
        + "so the view still shows the page it left; read it before you act on it.",
      "browser.notOpened"));
  });
});
