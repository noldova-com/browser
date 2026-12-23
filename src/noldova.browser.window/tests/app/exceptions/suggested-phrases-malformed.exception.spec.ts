/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ExceptionOptions } from "@noldova/context.exceptions";
import { describe, expect, it } from "vitest";

import { RuntimeAnswerMalformedException } from "../../../src/app/exceptions/runtime-answer-malformed.exception.ts";
import { SuggestedPhrasesMalformedException } from "../../../src/app/exceptions/suggested-phrases-malformed.exception.ts";

describe("SuggestedPhrasesMalformedException", () => {
  it("names itself and says what isn't in its form, at the path it is given, with its cause", () => {
    const cause: Error = new Error("$.x: Expected a string.");
    const error: SuggestedPhrasesMalformedException = new SuggestedPhrasesMalformedException("$.x", new ExceptionOptions(cause));

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause]).toEqual(["SuggestedPhrasesMalformedException", "The runtime part's suggested phrases aren't in the expected form.", "$.x", cause]);
  });
});
