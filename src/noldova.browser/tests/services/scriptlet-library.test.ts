/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CosmeticFilter } from "@ghostery/adblocker";
import { describe, expect, it } from "vitest";

import type { Scriptlet } from "../../src/models/scriptlet.ts";
import { ScriptletCall } from "../../src/models/scriptlet-call.ts";
import { ScriptletLibrary } from "../../src/services/scriptlet-library.ts";
import { WrittenScriptlet } from "../fixtures/written-scriptlet.fixture.ts";

const SHARED: Scriptlet = new WrittenScriptlet("shared.fn", [], "function shared(value) { return inner(value); }", ["inner.fn"]);
const INNER: Scriptlet = new WrittenScriptlet("inner.fn", [], "class Inner {} function inner(value) { return value + scriptletGlobals.mark; }", ["shared.fn", "missing.fn"]);
const MARK: Scriptlet = new WrittenScriptlet("mark.js", ["m.js"], "function mark(value) { scriptletGlobals.mark = 1; globalThis.kept = shared(value); } // ends so", ["shared.fn", "inner.fn"]);

function read(rule: string): ScriptletCall | null {
  const filter: CosmeticFilter | null = CosmeticFilter.parse(rule);
  if (Object.isNull(filter))
    throw new TypeError(`The engine doesn't take ${rule}.`);
  return new ScriptletLibrary([SHARED, INNER, MARK]).read(filter);
}

describe("ScriptletLibrary", () => {
  it("finds a scriptlet by its name or an alias, with or without the ending, and gives the rule's values apart", () => {
    expect(["mark", "mark.js", "m", "m.js"].map(t => read(`news.example##+js(${t}, a, 'b, c')`)))
      .toEqual(Array.from({ length: 4 }, () => new ScriptletCall(MARK, ["a", "b, c"])));
  });

  it("finds nothing for a shared function, an unknown name, an exception for all scriptlets or a rule that hides", () => {
    expect(["news.example##+js(shared.fn)", "news.example##+js(shared)", "news.example##+js(toString)", "news.example#@#+js()", "news.example##mark"].map(read))
      .toEqual([null, null, null, null, null]);
  });

  it("writes a scriptlet after each function it needs, given once, however they need one another", () => {
    const script: string = new ScriptletLibrary([SHARED, INNER, MARK]).write(new ScriptletCall(MARK, ["a"]));
    const page: Record<string, unknown> = {};

    new Function("globalThis", script)(page);

    expect([page, script.split("class Inner").length]).toEqual([{ kept: "a1" }, 2]);
  });
});
