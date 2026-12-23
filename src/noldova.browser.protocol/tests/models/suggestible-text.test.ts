/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { SuggestibleText } from "../../src/models/suggestible-text.ts";

const LOCAL_ORIGINS: readonly string[] = ["http://127.0.0.1:4173", "http://shop.localhost:3000"];

describe("SuggestibleText", () => {
  it.each(["weather", "rust borrow checker", "münchen", "東京", "rock 'n' roll", "salt & pepper", "covid-19", "top 10 films of 2026", "well-known, mostly", "ab", "a".repeat(120)])(
    "gives %j to send", (text: string) => {
      expect(SuggestibleText.read(text, LOCAL_ORIGINS)).toBe(text);
    });

  it("gives the text without the spaces around it", () => {
    expect(SuggestibleText.read("  rust borrow ", [])).toBe("rust borrow");
  });

  it.each([
    "", " ", "a", " a ", "a".repeat(121), "example.com", "https://", "nas:8080", "nas/files", "user@example", "back\\slash", "what?", "c#", "a=b", "100%", "snake_case", "Summer!", "tab\there",
    "line\nbreak", "2026", "4111 1111 1111 1111", "123-45-6789", "10, 20", "Summer2026", "a1b2c3d4", "a1b2-c3d4", "key abcdefg1 end", "\u202Eabc"
  ])("sends nothing of %j", (text: string) => {
    expect(SuggestibleText.read(text, LOCAL_ORIGINS)).toBeNull();
  });

  it.each(["lo", "localh", "LocalHost", "ht", "https", "ww", "www", "sh", "shop"])("sends nothing of %j, which begins an address or a site Settings names", (text: string) => {
    expect(SuggestibleText.read(text, LOCAL_ORIGINS)).toBeNull();
  });

  it("gives a word that begins no site Settings names any longer", () => {
    expect([SuggestibleText.read("shop", []), SuggestibleText.read("shopping", LOCAL_ORIGINS), SuggestibleText.read("local news", LOCAL_ORIGINS)]).toEqual(["shop", "shopping", "local news"]);
  });
});
