/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { KeptRemoval } from "../../src/models/kept-removal.ts";

describe("KeptRemoval", () => {
  it("stands for everything only without a site and a page", () => {
    expect([new KeptRemoval(1, null, null), new KeptRemoval(2, "example.com", null), new KeptRemoval(3, null, "https://example.com/a")].map(t => t.isOfAll)).toEqual([true, false, false]);
  });
});
