/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { ClosedPagesMalformedException } from "../../../src/app/exceptions/closed-pages-malformed.exception.ts";
import { RuntimeAnswerMalformedException } from "../../../src/app/exceptions/runtime-answer-malformed.exception.ts";

describe("ClosedPagesMalformedException", () => {
  it("names itself and says what isn't in its form, at the path it is given, with its cause", () => {
    const cause: Error = new Error("$.x: Expected a string.");
    const error: ClosedPagesMalformedException = new ClosedPagesMalformedException("$.x", new ExceptionOptions(cause));

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause]).toEqual(["ClosedPagesMalformedException", "The runtime part's closed tabs aren't in the expected form.", "$.x", cause]);
  });
});
