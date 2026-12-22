/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserWindowException } from "../../../src/app/exceptions/browser-window.exception.ts";
import { ClosePageArgumentsInvalidException } from "../../../src/app/exceptions/close-page-arguments-invalid.exception.ts";

describe("ClosePageArgumentsInvalidException", () => {
  it("names itself and says what browser.closePage needs, as a window exception", () => {
    const error: ClosePageArgumentsInvalidException = new ClosePageArgumentsInvalidException();

    expect(error).toBeInstanceOf(BrowserWindowException);
    expect([error.name, error.message]).toEqual(["ClosePageArgumentsInvalidException", "browser.closePage needs { profileKey, instance }: the profile key of the page's workspace, of lowercase letters, digits and hyphens other than links, and the page's instance as a lowercase UUID."]);
  });
});
