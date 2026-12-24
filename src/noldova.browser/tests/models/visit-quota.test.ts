/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { VisitQuota } from "../../src/models/visit-quota.ts";

const MINUTE: number = 60_000;

describe("VisitQuota", () => {
  it("gives a host twenty entries in ten minutes, and another host its own, also when both share a suffix", () => {
    const quota: VisitQuota = new VisitQuota();
    const taken: readonly boolean[] = Array.from({ length: 21 }, (_value: unknown, index: number) => quota.take("one.co.uk", index));

    expect([taken.filter(t => t).length, taken.at(-1), quota.take("two.co.uk", 30)]).toEqual([20, false, true]);
  });

  it("gives all hosts together forty in ten minutes, so a page gets no more by moving through names", () => {
    const quota: VisitQuota = new VisitQuota();
    const taken: readonly boolean[] = Array.from({ length: 41 }, (_value: unknown, index: number) => quota.take(`a${index}.example.com`, index));

    expect([taken.filter(t => t).length, taken.at(-1), quota.take("example.org", 10 * MINUTE)]).toEqual([40, false, true]);
  });

  it("gives more once the first are ten minutes old, and doesn't count those a clock set back left in the future", () => {
    const quota: VisitQuota = new VisitQuota();
    for (let index: number = 0; index < 20; index++)
      quota.take("example.com", (index < 5 ? 100 : 105) * MINUTE);

    expect([quota.take("example.com", 109 * MINUTE), quota.take("example.com", 110 * MINUTE), quota.take("example.com", 50 * MINUTE)]).toEqual([false, true, true]);
  });
});
