/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PageShareRequest } from "../../src/models/page-share-request.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("PageShareRequest", () => {
  it("reads its wire form and writes the same", () => {
    const request: PageShareRequest = PageShareRequest.fromJson({ instance: INSTANCE, session: "session-1", agentName: "Scout" });

    expect([request.instance, request.session, request.agentName]).toEqual([INSTANCE, "session-1", "Scout"]);
    expect(request.toJson()).toEqual({ instance: INSTANCE, session: "session-1", agentName: "Scout" });
  });

  it.each([
    ["session", { instance: INSTANCE, agentName: "Scout" }],
    ["agentName", { instance: INSTANCE, session: "s", agentName: null }],
    ["sites", { instance: INSTANCE, session: "s", agentName: "", sites: [] }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => PageShareRequest.fromJson(value)).toThrow(`$.${field}`);
  });
});
