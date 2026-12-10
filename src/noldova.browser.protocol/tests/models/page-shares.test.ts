/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PageShare } from "../../src/models/page-share.ts";
import { PageShares } from "../../src/models/page-shares.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("PageShares", () => {
  it("reads its wire form and writes the same, each share in its wire form", () => {
    const shares: PageShares = new PageShares([new PageShare(INSTANCE, "session-1", "Scout", [])]);

    expect(PageShares.fromJson(shares.toJson())).toEqual(shares);
    expect(new PageShares([]).toJson()).toEqual({ shares: [] });
  });

  it("refuses a share's wrong field at its item's path, and an unknown field", () => {
    expect(() => PageShares.fromJson({ shares: [{ instance: INSTANCE, session: 1, agentName: "", sites: [] }] })).toThrow("$.shares.0.session");
    expect(() => PageShares.fromJson({ shares: [], refused: [] })).toThrow("$.refused");
  });
});
