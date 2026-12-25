/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { PutAwayPagesAnswerMalformedException } from "../../../src/app/exceptions/put-away-pages-answer-malformed.exception.ts";
import { RuntimeAnswerMalformedException } from "../../../src/app/exceptions/runtime-answer-malformed.exception.ts";

describe("PutAwayPagesAnswerMalformedException", () => {
  it("names itself and says the runtime part's answer to a start without the tabs from last time isn't one, as a malformed answer at the path it is given", () => {
    const error: PutAwayPagesAnswerMalformedException = new PutAwayPagesAnswerMalformedException("$.isStart");

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause]).toEqual(["PutAwayPagesAnswerMalformedException", "The runtime part's answer to a start without the tabs from last time isn't one.", "$.isStart", undefined]);
  });

  it("keeps the failure it is given as its cause", () => {
    const cause: Error = new Error("$.isStart: Expected a boolean.");

    expect(new PutAwayPagesAnswerMalformedException("$.isStart", new ExceptionOptions(cause)).cause).toBe(cause);
  });
});
