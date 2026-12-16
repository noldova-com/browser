/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { PageBlockingMalformedException } from "../../../src/app/exceptions/page-blocking-malformed.exception.ts";
import { PageBlockings } from "../../../src/app/services/page-blockings.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const ONE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SETTING: string = "browser.unblockedSites";

describe("PageBlockings", () => {
  it("keeps what each page's event says last, until the page is forgotten or the part stops", () => {
    const context: WindowContext = new WindowContext();
    const blockings: PageBlockings = new PageBlockings(context);
    context.emit(BrowserEvents.pageBlocking, { instance: ONE, state: "On", count: 1, hosts: [], tracking: "Off", isTrackingPending: false });
    context.emit(BrowserEvents.pageBlocking, { instance: ONE, state: "On", count: 2, hosts: [], tracking: "Off", isTrackingPending: false });
    context.emit(BrowserEvents.pageBlocking, { instance: "two", state: "On", count: 5, hosts: [], tracking: "Off", isTrackingPending: false });
    const counts: readonly unknown[] = [blockings.pages().get(ONE)?.count, blockings.pages().get("two")?.count];
    blockings.forget("two");
    const kept: readonly string[] = [...blockings.pages().keys()];
    blockings.close();

    expect([counts, kept, blockings.pages().size, context.listenersOf(BrowserEvents.pageBlocking)]).toEqual([[2, 5], [ONE], 0, 0]);
  });

  it("reads a page's state, and logs one it can't read", async () => {
    const context: WindowContext = new WindowContext();
    const blockings: PageBlockings = new PageBlockings(context);

    await blockings.readAsync(ONE);
    context.answerRequest = () => Promise.resolve({});
    await blockings.readAsync(ONE);

    expect([blockings.pages().get(ONE)?.state, context.logs]).toEqual(["Off", [`What the ad blocker did on a page wasn't read: ${PageBlockingMalformedException.name}.`]]);
    blockings.close();
  });

  it("names a page's site as its host without www., and none for a page that has no site", () => {
    expect(["https://www.news.example/a", "https://m.news.example/", "https://www./", "http://[::1]/", "about:blank"].map(t => PageBlockings.siteOf(t)))
      .toEqual(["news.example", "m.news.example", "www", null, null]);
  });

  it("adds a site to the sites it's turned off on and takes it out again, and leaves the setting for a page without a site", async () => {
    const context: WindowContext = new WindowContext();
    const blockings: PageBlockings = new PageBlockings(context);
    context.settings.set(SETTING, "blog.example");

    await blockings.turnAsync(SETTING, "https://www.news.example/story", false);
    const off: unknown = context.settings.get(SETTING);
    await blockings.turnAsync(SETTING, "about:blank", false);
    await blockings.turnAsync(SETTING, "https://shop.news.example/", true);

    const on: unknown = context.settings.get(SETTING);
    context.settings.set(SETTING, 7);
    await blockings.turnAsync(SETTING, "https://first.example/", false);

    expect([off, on, context.settings.get(SETTING)]).toEqual(["blog.example, news.example", "blog.example", "first.example"]);
    blockings.close();
  });
});
