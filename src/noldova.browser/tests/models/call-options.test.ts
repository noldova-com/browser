/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ActionProgress } from "../../src/models/action-progress.ts";
import { CallOptions } from "../../src/models/call-options.ts";

describe("CallOptions", () => {
  const SIGNAL: AbortSignal = new AbortController().signal;
  const PROGRESS: ActionProgress = new ActionProgress(() => undefined);
  const OPTIONS: CallOptions = new CallOptions(SIGNAL, 5_000, 1_000, true, PROGRESS);

  function fieldsOf(options: CallOptions): unknown[] {
    return [options.signal, options.deadline, options.maximumReplyBytes, options.isReferenced, options.progress];
  }

  it("keeps its fields", () => {
    expect(fieldsOf(OPTIONS)).toEqual([SIGNAL, 5_000, 1_000, true, PROGRESS]);
  });

  it("reads a deadline that moves each time it is asked, in every copy that has no deadline of its own", () => {
    let deadline: number = 5_000;
    const moving: CallOptions = new CallOptions(SIGNAL, () => deadline, 1_000, true, PROGRESS);
    const copies: readonly CallOptions[] = [moving, moving.withSignal(SIGNAL), moving.withMaximumReplyBytes(10), moving.withProgress(PROGRESS), moving.withDeadline(7_000)];
    const before: readonly number[] = copies.map(t => t.deadline);

    deadline = 60_000;

    expect([before, copies.map(t => t.deadline)]).toEqual([[5_000, 5_000, 5_000, 5_000, 7_000], [60_000, 60_000, 60_000, 60_000, 7_000]]);
  });

  it("gives the same options with another signal", () => {
    const other: AbortSignal = new AbortController().signal;

    expect(fieldsOf(OPTIONS.withSignal(other))).toEqual([other, 5_000, 1_000, true, PROGRESS]);
    expect(OPTIONS.withSignal(other).signal).toBe(other);
  });

  it("gives the same options with another deadline", () => {
    expect(fieldsOf(OPTIONS.withDeadline(7_000))).toEqual([SIGNAL, 7_000, 1_000, true, PROGRESS]);
  });

  it("gives the same options with another reply limit", () => {
    expect(fieldsOf(OPTIONS.withMaximumReplyBytes(100_000))).toEqual([SIGNAL, 5_000, 100_000, true, PROGRESS]);
  });

  it("gives the same options with another progress", () => {
    const other: ActionProgress = new ActionProgress(() => undefined);

    expect(fieldsOf(OPTIONS.withProgress(other))).toEqual([SIGNAL, 5_000, 1_000, true, other]);
    expect(OPTIONS.withProgress(other).progress).toBe(other);
  });
});
