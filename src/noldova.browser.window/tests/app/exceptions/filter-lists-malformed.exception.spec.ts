/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { FilterListsMalformedException } from "../../../src/app/exceptions/filter-lists-malformed.exception.ts";
import { RuntimeAnswerMalformedException } from "../../../src/app/exceptions/runtime-answer-malformed.exception.ts";

describe("FilterListsMalformedException", () => {
  it("names itself and says what isn't in its form, at the path it is given, with its cause", () => {
    const cause: Error = new Error("$.count: Expected an integer.");
    const error: FilterListsMalformedException = new FilterListsMalformedException("$.count", new ExceptionOptions(cause));

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause]).toEqual(["FilterListsMalformedException", "The runtime part's state of the filter lists isn't in the expected form.", "$.count", cause]);
  });
});
