/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserWindowException } from "../../../src/app/exceptions/browser-window.exception.ts";
import { SearchTooLongException } from "../../../src/app/exceptions/search-too-long.exception.ts";

describe("SearchTooLongException", () => {
  it("names itself and says that the text is too long, as a window exception", () => {
    const error: SearchTooLongException = new SearchTooLongException();

    expect(error).toBeInstanceOf(BrowserWindowException);
    expect([error.name, error.message]).toEqual(["SearchTooLongException", "The text is too long to search for."]);
  });
});
