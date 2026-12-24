/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BookmarkFolderRequest } from "../../src/models/bookmark-folder-request.ts";

describe("BookmarkFolderRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: BookmarkFolderRequest = BookmarkFolderRequest.fromJson({ folder: null, name: "News" });

    expect(message).toEqual(new BookmarkFolderRequest(null, "News"));
    expect(message.toJson()).toEqual({ folder: null, name: "News" });
  });

  it.each([
    ["folder", { folder: "7" }],
    ["name", { name: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ folder: null, name: "News" }, ...change };

    expect(() => BookmarkFolderRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkFolderRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
