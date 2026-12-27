/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { AddressParts } from "../../../src/app/services/address-parts.ts";

describe("AddressParts", () => {
  function tellAll(...paths: readonly string[]): readonly string[] {
    const all: readonly string[] = paths.map(t => URL.canParse(t) ? t : `https://x.example${t}`);
    return all.map(t => AddressParts.tell(t, all.filter(u => u !== t)));
  }

  it("says nothing of an address that stands alone", () => {
    expect(tellAll("/home")).toEqual([""]);
  });

  it("goes on only until the addresses differ", () => {
    expect([tellAll("/home/me/today", "/explore/all"), tellAll("/a/1/x", "/a/2/x", "/b/3"), tellAll("/home", "/home/me"), tellAll("/home", "/home/")])
      .toEqual([["/home", "/explore"], ["/a/1", "/a/2", "/b"], ["/home", "/home/me"], ["/home", "/home/"]]);
  });

  it("leaves out what all of them start with, unless that is as short", () => {
    expect([tellAll("/docs/guide/one", "/docs/guide/two"), tellAll("/a/one", "/a/two"), tellAll("/watch?v=1&t=5", "/watch?v=2&t=5"), tellAll("/list?sort=new&page=1", "/list?sort=new&page=2"), tellAll("/news#top", "/news#end")])
      .toEqual([["/…/one", "/…/two"], ["/a/one", "/a/two"], ["/…?v=1", "/…?v=2"], ["/…&page=1", "/…&page=2"], ["/…#top", "/…#end"]]);
  });

  it("tells an address from the same one with a lone ? or # at its end", () => {
    expect([tellAll("/a", "/a#"), tellAll("/a", "/a?"), tellAll("/a?", "/a#", "/a?#")]).toEqual([["/a", "/a#"], ["/a", "/a?"], ["/a?", "/a#", "/a?#"]]);
  });

  it("shows the scheme and the host where nothing else differs", () => {
    expect(tellAll("http://x.example/news/today", "https://x.example/news/today")).toEqual(["http://x.example/…/today", "https://x.example/…/today"]);
  });

  it("cuts a very long part at its end, and takes a text that is no address as a whole", () => {
    const [long]: readonly string[] = tellAll(`/${"a".repeat(5000)}`, "/b");

    expect([long?.startsWith("/aaa"), long?.endsWith("a…"), AddressParts.tell("not an address", ["other"])]).toEqual([true, true, "not an address"]);
  });
});
