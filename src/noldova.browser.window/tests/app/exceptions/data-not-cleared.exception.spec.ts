/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserWindowException } from "../../../src/app/exceptions/browser-window.exception.ts";
import { DataNotClearedException } from "../../../src/app/exceptions/data-not-cleared.exception.ts";

describe("DataNotClearedException", () => {
  it("names itself and says the answers stayed, as a window exception", () => {
    const error: DataNotClearedException = new DataNotClearedException();

    expect(error).toBeInstanceOf(BrowserWindowException);
    expect([error.name, error.message]).toEqual(["DataNotClearedException", "Noldova Desktop didn't forget the person's answers to sites."]);
  });
});
