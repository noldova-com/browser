/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { SearchArgumentsInvalidException } from "../../../src/app/exceptions/search-arguments-invalid.exception.ts";
import { SearchTooLongException } from "../../../src/app/exceptions/search-too-long.exception.ts";
import { SearchArguments } from "../../../src/app/services/search-arguments.ts";

describe("SearchArguments", () => {
  it("reads the text as one line, with one space where it has line breaks, tabs or several spaces", () => {
    expect([SearchArguments.read({ text: "rust book" }), SearchArguments.read({ text: "  cannot find\n\n\tname   'x'\r\n" })]).toEqual(["rust book", "cannot find name 'x'"]);
    expect(SearchArguments.isValid({ text: "rust" })).toBe(true);
  });

  it("takes up to 500 characters, counted once the text is one line, and refuses more", () => {
    const longest: string = `${"a".repeat(498)} b`;
    expect([SearchArguments.isValid({ text: longest }), SearchArguments.read({ text: `\n${longest.replace(" ", " \n ")}\n` })]).toEqual([true, longest]);
    expect(SearchArguments.isValid({ text: `${longest}c` })).toBe(false);
    expect(() => SearchArguments.read({ text: `${longest}c` })).toThrow(SearchTooLongException);
  });

  it("refuses arguments that aren't an object, or whose text is missing, blank or not a text", () => {
    for (const commandArguments of [null, "rust", ["rust"], {}, { words: "rust" }, { text: null }, { text: 1 }, { text: "" }, { text: " \n\t" }]) {
      expect(SearchArguments.isValid(commandArguments), JSON.stringify(commandArguments)).toBe(false);
      expect(() => SearchArguments.read(commandArguments), JSON.stringify(commandArguments)).toThrow(SearchArgumentsInvalidException);
    }
  });
});
