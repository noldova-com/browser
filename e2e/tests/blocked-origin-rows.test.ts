/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { describe, expect, it } from "vitest";

import { BlockedOriginRows } from "../fixtures/blocked-origin-rows.ts";

const MODEL = [
  "## Isolation",
  "",
  "### Blocked origins",
  "",
  "Each row is a named test.",
  "",
  "| Case | Example | Result |",
  "|---|---|---|",
  "| Origin not allowed | `https://example.org/` | Refused |",
  "| `srcdoc` subframe | `<iframe srcdoc=\"<p>Hello</p>\">` | Loads, with its parent's origin |",
  "| Subresource on loopback | `fetch(\"http://127.0.0.1:4200/\")` | Refused |",
  "",
  "## Calls on the view",
  "",
  "| Domain | Allowed | Refused |",
  "|---|---|---|",
  "| Page | `captureScreenshot` | `navigate` |"
].join("\n");

const TESTING = "`subresources.spec.ts` has the rows \"Subresource on loopback\" and \"Subresource on a private address\".\n";
const SPECS: ReadonlyMap<string, readonly string[]> = new Map([
  ["blocked-origins.spec.ts", ["Origin not allowed"]],
  ["subresources.spec.ts", ["Subresource on loopback", "Subresource on a private address"]],
  ["page.spec.ts", ["the pane"]]
]);

function problems(rows: readonly string[], tested: readonly string[], testing: string = TESTING): readonly string[] {
  return BlockedOriginRows.problems(rows, tested, testing, t => SPECS.get(t) ?? null);
}

describe("BlockedOriginRows", () => {
  it("reads the case names of the blocked-origin table alone, not another section's table", () => {
    expect(BlockedOriginRows.read(MODEL)).toEqual(["Origin not allowed", "`srcdoc` subframe", "Subresource on loopback"]);
  });

  it("reads the table to the end of the document when no heading follows it", () => {
    expect(BlockedOriginRows.read(MODEL.slice(0, MODEL.indexOf("\n## Calls")))).toEqual(["Origin not allowed", "`srcdoc` subframe", "Subresource on loopback"]);
  });

  it("reads no rows from a document without the section", () => {
    expect(BlockedOriginRows.read("## Isolation\n\n| Case | Example | Result |\n| Origin not allowed | a | b |\n")).toEqual([]);
  });

  it("reads every group and test title Playwright lists for the spec, a title a loop built from data too, and none of another spec's", () => {
    const listing = [
      "Listing tests:",
      "  [others] › schemes.spec.ts:56:3 › schemes › The app's window URL › refuses a navigation to file:",
      "  [others] › schemes.spec.ts:56:3 › schemes › Other schemes › refuses a navigation to data:",
      "  [others] › e2e\\specs\\schemes.spec.ts:88:3 › schemes › `about:srcdoc` at the top",
      "  [others] › old-schemes.spec.ts:9:3 › Not this spec's",
      "Total: 4 tests in 2 files"
    ].join("\r\n");

    expect(BlockedOriginRows.titles(listing, "schemes.spec.ts"))
      .toEqual(["schemes", "The app's window URL", "refuses a navigation to file:", "Other schemes", "refuses a navigation to data:", "`about:srcdoc` at the top"]);
  });

  it("reads no titles from a listing with no test of the spec", () => {
    expect(BlockedOriginRows.titles("Listing tests:\nTotal: 0 tests in 0 files\n", "schemes.spec.ts")).toEqual([]);
  });

  it("finds nothing wrong when each row has its test here or in the spec the testing document names for it", () => {
    expect(problems(BlockedOriginRows.read(MODEL), ["Origin not allowed", "`srcdoc` subframe"])).toEqual([]);
  });

  it("names a row with no test, as when its row of the spec's list is removed", () => {
    expect(problems(BlockedOriginRows.read(MODEL), ["`srcdoc` subframe"]))
      .toEqual(["\"Origin not allowed\" has no test in blocked-origins.spec.ts, and TESTING.md names no other spec for it."]);
  });

  it("names a test that names no row, as when the table loses its row", () => {
    expect(problems(["`srcdoc` subframe", "Subresource on loopback"], ["Origin not allowed", "`srcdoc` subframe"]))
      .toEqual(["blocked-origins.spec.ts's test \"Origin not allowed\" names no row of the table."]);
  });

  it("names a row the testing document places in a spec that doesn't exist", () => {
    expect(problems(["Subresource on loopback"], [], "`subresource.spec.ts` has the row \"Subresource on loopback\".\n"))
      .toEqual(["\"Subresource on loopback\" is in subresource.spec.ts, as TESTING.md says, but no such spec exists."]);
  });

  it("names a row the testing document places beside a spec that has no test or group titled with it", () => {
    expect(problems(["Origin not allowed"], [], "[#124](x) brings the row \"Origin not allowed\". `page.spec.ts`'s moves come later.\n"))
      .toEqual(["\"Origin not allowed\" is in page.spec.ts, as TESTING.md says, but no test or group there is titled with it."]);
  });

  it("takes a row one of the specs its line names titles a test with, though another spec on the line doesn't", () => {
    expect(problems(["Subresource on loopback"], [], "`page.spec.ts` and `subresources.spec.ts` have \"Subresource on loopback\".\n")).toEqual([]);
  });

  it("takes neither a line that names the row unquoted nor one that names only blocked-origins.spec.ts as the row's other spec", () => {
    const testing = "`subresources.spec.ts` covers Origin not allowed.\n`blocked-origins.spec.ts` has \"Origin not allowed\".\n";

    expect(problems(["Origin not allowed"], [], testing))
      .toEqual(["\"Origin not allowed\" has no test in blocked-origins.spec.ts, and TESTING.md names no other spec for it."]);
  });
});
