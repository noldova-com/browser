/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ExpectedLoad } from "../../src/models/expected-load.ts";
import type { PendingLoad } from "../../src/models/pending-load.ts";
import { PendingNavigation } from "../../src/models/pending-navigation.ts";
import { TabShare } from "../../src/models/tab-share.ts";

describe("PendingNavigation", () => {
  // Whether the promise settled by the time the microtasks queued now ran.
  const isSettledAsync = async (promise: Promise<void>): Promise<boolean> => {
    let isSettled: boolean = false;
    void promise.then(() => {
      isSettled = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    return isSettled;
  };

  it("waits for no navigation at first, so its end settles at once", async () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");

    expect([navigation.frameId, navigation.isPending, await isSettledAsync(navigation.ended)]).toEqual(["main", false, true]);
  });

  it("is pending from a navigation's start until its end, which settles the end it gave while pending", async () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    navigation.start("https://shop.test/help");
    const ended: Promise<void> = navigation.ended;
    const pending: [boolean, boolean] = [navigation.isPending, await isSettledAsync(ended)];

    navigation.end();

    expect([pending, navigation.isPending, await isSettledAsync(ended)]).toEqual([[true, false], false, true]);
  });

  it("keeps one end through a second start while pending, and settles each start's promise at the next start", async () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    const first: Promise<void> = navigation.started;
    navigation.start("https://shop.test/help");
    const ended: Promise<void> = navigation.ended;
    const second: Promise<void> = navigation.started;
    const before: [boolean, boolean] = [await isSettledAsync(first), await isSettledAsync(second)];

    navigation.start("https://shop.test/help");
    navigation.end();

    expect([before, await isSettledAsync(second), await isSettledAsync(ended)]).toEqual([[true, false], true, true]);
  });

  it("gives a new end to a navigation that starts after the last one ended", async () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    navigation.start("https://shop.test/help");
    navigation.end();
    navigation.start("https://shop.test/help");

    expect([navigation.isPending, await isSettledAsync(navigation.ended)]).toEqual([true, false]);
  });

  it("gives each start its own load, by its address, until the navigation ends", () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    const loads: (PendingLoad | null)[] = [navigation.load];
    navigation.start("https://shop.test/help");
    loads.push(navigation.load);
    navigation.start("https://shop.test/help");
    loads.push(navigation.load);
    navigation.end();
    loads.push(navigation.load);

    expect(loads.map(t => t?.url)).toEqual([undefined, "https://shop.test/help", "https://shop.test/help", undefined]);
    expect(loads[1]).not.toBe(loads[2]);
  });

  it("counts only the next start at the expected address as the share's own, with or without its fragment", () => {
    const share: TabShare = new TabShare("page-1", "session-1", "Scout");
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    const shares: (TabShare | null | undefined)[] = [];
    const start = (url: string): void => {
      navigation.start(url);
      shares.push(navigation.load?.share);
    };
    navigation.expect(new ExpectedLoad("https://shop.test/help#top", share));
    start("https://shop.test/other");
    start("https://shop.test/help");
    start("https://shop.test/help");
    navigation.expect(new ExpectedLoad("https://shop.test/help", share));
    navigation.expect(null);
    start("https://shop.test/help");

    expect(shares).toEqual([null, share, null, null]);
  });

  it("ignores an end while no navigation is pending", () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    navigation.end();

    expect(navigation.isPending).toBe(false);
  });

  it("follows the main frame a later read names", () => {
    const navigation: PendingNavigation = new PendingNavigation("main", "https://shop.test/");
    navigation.show("main-2", "https://shop.test/cart");
    navigation.start("https://shop.test/help");

    expect([navigation.frameId, navigation.load?.frame.address]).toEqual(["main-2", "https://shop.test/cart"]);
  });
});
