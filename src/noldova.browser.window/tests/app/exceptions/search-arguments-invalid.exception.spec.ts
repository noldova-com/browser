/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserWindowException } from "../../../src/app/exceptions/browser-window.exception.ts";
import { SearchArgumentsInvalidException } from "../../../src/app/exceptions/search-arguments-invalid.exception.ts";

describe("SearchArgumentsInvalidException", () => {
  it("names itself and says what browser.search needs, as a window exception", () => {
    const error: SearchArgumentsInvalidException = new SearchArgumentsInvalidException();

    expect(error).toBeInstanceOf(BrowserWindowException);
    expect([error.name, error.message]).toEqual(["SearchArgumentsInvalidException", "browser.search needs { text }: the words to search for, as text that isn't blank."]);
  });
});
