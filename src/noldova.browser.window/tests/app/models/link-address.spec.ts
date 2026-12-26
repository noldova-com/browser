/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { LinkAddress } from "../../../src/app/models/link-address.ts";

describe("LinkAddress", () => {
  const COMMON: string = "https://shops.example/tea/by-post/leaves?sort=near&from=1#list";

  it.each([
    ["leaves out https", "https://shops.example/tea", ["", "shops.example", "/tea"]],
    ["shows the site's own page as the address field does", "https://shops.example", ["", "shops.example", "/"]],
    ["shows http and the port", "http://shops.example:8080/tea", ["http://", "shops.example:8080", "/tea"]],
    ["shows a name with look-alike letters in the form the address field shows", "https://\u0430pple.example/", ["", "xn--pple-43d.example", "/"]],
    ["shows a name's right-to-left letters and the path's as codes, so they can't turn the text around", "https://shops.example/\u202Ecod.exe", ["", "shops.example", "/%E2%80%AEcod.exe"]],
    ["leaves out a user name that could pass for the website's", "https://bank.example:pin@shops.example/tea", ["", "shops.example", "/tea"]],
    ["shows an address without a website whole", "mailto:hello@shops.example?subject=Tea", ["mailto:", "", "hello@shops.example?subject=Tea"]],
    ["shows a script's address as text", "javascript:void(0)", ["javascript:", "", "void(0)"]],
    ["shows a file's address", "file:///shared/tea.pdf", ["file:", "", "///shared/tea.pdf"]]
  ])("%s", (_name, address, expected) => {
    const read: LinkAddress | null = LinkAddress.read(address);

    expect([read?.scheme, read?.host, `${String(read?.start)}${String(read?.end)}`]).toEqual(expected);
  });

  it("splits what follows the website's name so its last 16 characters, or half of a short one, stay", () => {
    const long: LinkAddress | null = LinkAddress.read(COMMON);
    const short: LinkAddress | null = LinkAddress.read("https://shops.example/tea");

    expect([long?.start, long?.end, short?.start, short?.end]).toEqual(["/tea/by-post/leaves?sort=", "near&from=1#list", "/t", "ea"]);
  });

  it("reads none from what is no address", () => {
    expect(["", "tea", "https://"].map(t => LinkAddress.read(t))).toEqual([null, null, null]);
  });
});
