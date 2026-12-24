/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { VisitStart } from "../../src/models/visit-start.ts";

describe("VisitStart", () => {
  it("keeps what is known as the load begins", () => {
    expect(new VisitStart("https://example.com/", 2, true, false)).toMatchObject({ url: "https://example.com/", holdCount: 2, isRepeat: true, isByPage: false });
  });
});
