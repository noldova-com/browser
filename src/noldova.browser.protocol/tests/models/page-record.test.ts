/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { PageRecord } from "../../src/models/page-record.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("PageRecord", () => {
  it("reads its wire form and writes the same, an empty address too", () => {
    const record: PageRecord = PageRecord.fromJson({ instance: INSTANCE, profileKey: "folder-1", url: "" });

    expect([record, [record.instance, record.profileKey, record.url], record.toJson()])
      .toEqual([expect.any(PageRecord), [INSTANCE, "folder-1", ""], { instance: INSTANCE, profileKey: "folder-1", url: "" }]);
  });

  it("round trips the tab's PNG but discards external URLs, malformed data and oversized images", () => {
    const page = { instance: INSTANCE, profileKey: "folder-1", url: "https://docs.example.com/" };
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    expect(PageRecord.fromJson({ ...page, image }).toJson()).toEqual({ ...page, image });
    for (const invalid of ["https://other.example.com/icon", "data:image/png;base64,xxxx", image + "AAAA", image.slice(0, -1) + "A".repeat(21_849)])
      expect(PageRecord.fromJson({ ...page, image: invalid }).toJson()).toEqual(page);
  });

  it("round trips the tab's title, and an empty one counts as none", () => {
    const page = { instance: INSTANCE, profileKey: "folder-1", url: "https://docs.example.com/" };

    expect([PageRecord.fromJson({ ...page, title: "Docs" }).toJson(), PageRecord.fromJson({ ...page, title: "" }).toJson()]).toEqual([{ ...page, title: "Docs" }, page]);
  });

  it("round trips that a page led the tab to its address, and leaves it out otherwise", () => {
    const page = { instance: INSTANCE, profileKey: "links", url: "http://127.0.0.1:1455/" };
    const led: PageRecord = PageRecord.fromJson({ ...page, isLed: true });

    expect([led.isLed, led.toJson(), PageRecord.fromJson({ ...page, isLed: false }).toJson()]).toEqual([true, { ...page, isLed: true }, page]);
  });

  it.each([
    ["instance", { profileKey: "folder-1", url: "" }],
    ["profileKey", { instance: INSTANCE, url: "" }],
    ["url", { instance: INSTANCE, profileKey: "folder-1" }],
    ["instance", { instance: 1, profileKey: "folder-1", url: "" }],
    ["profileKey", { instance: INSTANCE, profileKey: null, url: "" }],
    ["url", { instance: INSTANCE, profileKey: "folder-1", url: false }],
    ["title", { instance: INSTANCE, profileKey: "folder-1", url: "", title: 1 }],
    ["isLed", { instance: INSTANCE, profileKey: "folder-1", url: "", isLed: "yes" }],
    ["name", { instance: INSTANCE, profileKey: "folder-1", url: "", name: "Docs" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => PageRecord.fromJson(value, "$.record")).toThrow(JsonException);
    expect(() => PageRecord.fromJson(value, "$.record")).toThrow(`$.record.${field}: `);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => PageRecord.fromJson(1)).toThrow("$: ");
  });
});
