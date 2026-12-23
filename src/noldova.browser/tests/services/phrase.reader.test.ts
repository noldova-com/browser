/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PhraseReader } from "../../src/services/phrase.reader.ts";

describe("PhraseReader", () => {
  it("reads a list whose second item is the phrases, without the typed text itself, a repeat or more than four", () => {
    const answer: string = JSON.stringify(["rust", ["Rust", "rust lang", "rust lang", "rust book", "rust game", "rust map", "rust wiki"], [], {}]);

    expect(PhraseReader.read(answer, "rust")).toEqual(["rust lang", "rust book", "rust game", "rust map"]);
  });

  it("reads Bing's groups", () => {
    const answer: string = JSON.stringify({ AS: { Results: [{ Suggests: [{ Txt: "rust lang" }, { Sk: "" }] }, { Type: "AS" }, { Suggests: [{ Txt: "rust book" }] }] } });

    expect(PhraseReader.read(answer, "rust")).toEqual(["rust lang", "rust book"]);
  });

  it("drops the signs that hide or turn text, and phrases that are empty, too long or no text", () => {
    const answer: string = JSON.stringify(["rust", [" a\u202Eb\u0000c ", "\u200E", "x".repeat(121), 1, null, "ok"]]);

    expect(PhraseReader.read(answer, "rust")).toEqual(["abc", "ok"]);
  });

  it.each(["{}", "[]", "null", "1", "[\"rust\", 1]", "{\"AS\":[]}", "{\"AS\":{\"Results\":[null]}}"])("reads no phrases from %s", (answer: string) => {
    expect(PhraseReader.read(answer, "rust")).toEqual([]);
  });

  it("fails on text that isn't JSON", () => {
    expect(() => PhraseReader.read("<html>", "rust")).toThrow(SyntaxError);
  });
});
