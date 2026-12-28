/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ZoomWheel } from "../../../src/app/services/zoom-wheel.ts";

describe("ZoomWheel", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function turn(deltaY: number, init: WheelEventInit = { ctrlKey: true }): WheelEvent {
    return new WheelEvent("wheel", { deltaY, cancelable: true, ...init });
  }

  it("steps for a turn with the platform's modifier alone, up to zoom in, and keeps it from the window", () => {
    const seen: unknown[] = [];
    for (const [platform, init] of [["linux", { ctrlKey: true }], ["linux", { metaKey: true }], ["win32", { ctrlKey: true }], ["win32", {}], ["darwin", { metaKey: true }], ["darwin", { ctrlKey: true }]] as const)
      for (const deltaY of [-100, 100, 0]) {
        const event: WheelEvent = turn(deltaY, init);
        seen.push([new ZoomWheel(platform).turn(event), event.defaultPrevented]);
      }

    const [steps, none] = [[[1, true], [-1, true], [0, false]], [[0, false], [0, false], [0, false]]];
    expect(seen).toEqual([...steps, ...none, ...steps, ...none, ...steps, ...none]);
  });

  it("steps at once for the first turn after a pause and for one the other way, and while it goes on for each further 100 pixels, once at most", () => {
    const wheel: ZoomWheel = new ZoomWheel("linux");
    const steps: number[] = [-4, -40, -59, -1, -500, -99, 4, 99].map(t => wheel.turn(turn(t)));
    vi.advanceTimersByTime(54);
    steps.push(wheel.turn(turn(0.5)));
    vi.advanceTimersByTime(55);
    steps.push(wheel.turn(turn(0.5)));

    expect(steps).toEqual([1, 0, 0, 1, 1, 0, -1, 0, 0, -1]);
  });
});
