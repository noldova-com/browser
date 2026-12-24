/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { Visit } from "../../src/models/visit.ts";

describe("Visit", () => {
  it.each([
    ["https://example.com/a?b=c", "https://example.com/a?b=c"], ["https://ann:secret@example.com/", "https://example.com/"], ["https://example.com/a#access_token=1", "https://example.com/a"],
    ["https://example.com/a#top", "https://example.com/a"], ["https://example.com/#/inbox/7", "https://example.com/#/inbox/7"], ["https://example.com/#!/inbox?token=1", "https://example.com/#!/inbox"],
    ["https://example.com/#/token=1", "https://example.com/"], ["http://localhost:3000/", "http://localhost:3000/"], ["about:blank", null], ["file:///etc/hosts", null], ["", null],
    [`https://example.com/${"a".repeat(2_028)}`, `https://example.com/${"a".repeat(2_028)}`], [`https://example.com/${"a".repeat(2_029)}`, null]
  ])("keeps %j as %j", (address: string, url: string | null) => {
    expect(Visit.read(address, 5)?.url ?? null).toBe(url);
  });

  it("knows the site with its port, and the day on the person's own clock", () => {
    const visit: Visit | null = Visit.read("https://docs.example.com:8443/a", new Date(2026, 0, 9, 23, 59, 59).getTime());
    const next: Visit | null = Visit.read("https://docs.example.com:8443/a", new Date(2026, 0, 10).getTime());

    expect([visit?.host, visit?.day, next?.day]).toEqual(["docs.example.com:8443", "2026-01-09", "2026-01-10"]);
  });

  it("makes a title plain text of at most 512 characters", () => {
    expect([" A\n\tpage\u202E ", "a".repeat(600), `${"a".repeat(511)}\u{1F600}`].map(t => Visit.titleOf(t))).toEqual(["A page", "a".repeat(512), "a".repeat(511)]);
  });
});
