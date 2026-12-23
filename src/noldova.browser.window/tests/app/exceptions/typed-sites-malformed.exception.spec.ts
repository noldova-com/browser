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
import { TypedSitesMalformedException } from "../../../src/app/exceptions/typed-sites-malformed.exception.ts";

describe("TypedSitesMalformedException", () => {
  it("names itself and says what isn't in its form, at the path it is given, with its cause", () => {
    const cause: Error = new Error("$.x: Expected a string.");
    const error: TypedSitesMalformedException = new TypedSitesMalformedException("$.x", new ExceptionOptions(cause));

    expect(error).toBeInstanceOf(RuntimeAnswerMalformedException);
    expect([error.name, error.message, error.path, error.cause]).toEqual(["TypedSitesMalformedException", "The runtime part's typed sites aren't in the expected form.", "$.x", cause]);
  });
});
