/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { RequestNotice } from "../../../src/app/models/request-notice.ts";
import { PaneController } from "../../../src/app/services/pane-controller.ts";

describe("RequestNotice", () => {
  const tab: PaneController = new PaneController(null);

  it("keeps its glyph, its message, its action, its target and its tab", () => {
    const notice: RequestNotice = new RequestNotice("block", "The page wanted to download a file.", null, "https://one.example", tab);

    expect([notice.glyph, notice.message, notice.action, notice.target]).toEqual(["block", "The page wanted to download a file.", null, "https://one.example"]);
    expect(notice.tab).toBe(tab);
  });

  it("is the same as another only when that says and offers the same for the same target in the same tab", () => {
    const notice: RequestNotice = new RequestNotice("block", "Closed.", "Allow", "https://one.example", tab);
    const others: RequestNotice[] = [
      new RequestNotice("block", "Closed.", "Allow", "https://one.example", tab),
      new RequestNotice("tab", "Closed.", "Allow", "https://one.example", tab),
      new RequestNotice("block", "Open.", "Allow", "https://one.example", tab),
      new RequestNotice("block", "Closed.", null, "https://one.example", tab),
      new RequestNotice("block", "Closed.", "Allow", "https://two.example", tab),
      new RequestNotice("block", "Closed.", "Allow", "https://one.example", new PaneController(null))
    ];

    expect(others.map(t => notice.isSame(t))).toEqual([true, false, false, false, false, false]);
    expect(new Set([notice, ...others].map(t => t.id)).size).toBe(7);
  });
});
