/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PageTabKey } from "../../../src/app/services/page-tab-key.ts";

describe("PageTabKey", () => {
  it("reads the page of the tab a menu's row is for", () => {
    expect(PageTabKey.instanceOf({ tab: "document/browser.page/3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d" })).toBe("3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d");
  });

  it("reads none for another document's tab or without one", () => {
    expect([null, "tab", {}, { tab: 1 }, { tab: "document/browser.history/main" }].map(t => PageTabKey.instanceOf(t))).toEqual([null, null, null, null, null]);
  });
});
