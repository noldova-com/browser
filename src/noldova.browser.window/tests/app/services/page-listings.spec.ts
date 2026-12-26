/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, computed } from "@angular/core";
import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { ListedPagesMalformedException } from "../../../src/app/exceptions/listed-pages-malformed.exception.ts";
import { PageListings } from "../../../src/app/services/page-listings.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const HELD: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OPENED: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const OTHER: string = "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a";

describe("PageListings", () => {
  it("keeps a held tab, a page opened from one and every page of an app's workspace to the sites, and no other tab of the person's, until it closes", () => {
    const context: WindowContext = new WindowContext();
    const listings: PageListings = new PageListings(context);

    context.emit(BrowserEvents.listedPages, { held: [HELD], opened: [OPENED], asking: [] });

    expect([HELD, OPENED, OTHER].map(t => [listings.isHeld(t), listings.keepsToList(t, "links"), listings.keepsToList(t, "workspace-1")]))
      .toEqual([[true, true, true], [false, true, true], [false, false, true]]);
    listings.close();
    expect(context.listenersOf(BrowserEvents.listedPages)).toBe(0);
  });

  it("tells the runtime part that the person goes on in a listed page, logs a failure, and has nothing to wait for in any other", async () => {
    const context: WindowContext = new WindowContext();
    const listings: PageListings = new PageListings(context);
    context.emit(BrowserEvents.listedPages, { held: [HELD], opened: [OPENED], asking: [] });

    await listings.resume(HELD);
    context.answerRequest = () => Promise.reject(new TypeError("Disconnected."));
    await listings.resume(OPENED);

    expect(listings.resume(OTHER)).toBeNull();
    expect(context.requests.filter(t => t.method === BrowserMethods.resumePage).map(t => t.parameters)).toEqual([{ instance: HELD }, { instance: OPENED }]);
    expect(context.logs).toEqual(["A tab an agent acted in wasn't opened to any site again, so it keeps to the workspace's sites: TypeError."]);
    listings.close();
  });

  it("reads the tabs, keeps a change that came meanwhile, and logs an answer it can't read", async () => {
    const context: WindowContext = new WindowContext();
    const listings: PageListings = new PageListings(context);
    const answers: JsonValue[] = [{ held: [HELD], opened: [], asking: [] }, { held: [], opened: [], asking: [] }, null];
    context.answerRequest = async method => {
      const answer: JsonValue | undefined = method === BrowserMethods.readListedPages ? answers.shift() : undefined;
      if (answers.length === 1)
        context.emit(BrowserEvents.listedPages, { held: [OTHER], opened: [], asking: [] });
      return answer ?? null;
    };

    const first: unknown[] = [await listings.readAsync(), listings.isHeld(HELD)];
    const second: unknown[] = [await listings.readAsync(), listings.isHeld(HELD), listings.isHeld(OTHER)];
    const third: unknown[] = [await listings.readAsync(), listings.isHeld(OTHER)];

    expect([first, second, third]).toEqual([[true, true], [true, false, true], [false, true]]);
    expect(context.logs).toEqual([`The tabs that keep to the workspace's sites weren't read, so a refused page there may give another reason until the next change: ${ListedPagesMalformedException.name}.`]);
    listings.close();
  });

  it("counts every page as an agent's until the runtime part says which are, one of the person's tabs only while an agent has it, waits for the first answer once, and tells of each change", async () => {
    const context: WindowContext = new WindowContext();
    let told: number = 0;
    const listings: PageListings = new PageListings(context, () => told++);
    context.answerRequest = () => Promise.resolve({ held: [HELD], opened: [OPENED], asking: [HELD, OTHER] });
    const before: boolean = listings.isAgents(OTHER, "links");

    await Promise.all([listings.prepareAsync(), listings.prepareAsync()]);

    expect([before, told, context.requests.length]).toEqual([true, 1, 1]);
    expect([HELD, OPENED, OTHER].map(t => [listings.isAgents(t, "links"), listings.isAgents(t, "workspace-1")])).toEqual([[true, true], [true, false], [false, true]]);
    listings.close();
  });

  it("tells who shows it once the first read says that no tab asks again", async () => {
    const context: WindowContext = new WindowContext();
    const listings: PageListings = new PageListings(context);
    context.answerRequest = () => Promise.resolve({ held: [], opened: [], asking: [] });
    const asks: Signal<boolean> = computed(() => listings.keepsAsking(OTHER, "links"));

    const before: boolean = asks();
    await listings.readAsync();

    expect([before, asks()]).toEqual([true, false]);
    listings.close();
  });

  it("asks again in the tabs the runtime part names, in every page of an app's workspace, and in each tab until the runtime part said", () => {
    const context: WindowContext = new WindowContext();
    const listings: PageListings = new PageListings(context);

    const before: boolean = listings.keepsAsking(OTHER, "links");
    context.emit(BrowserEvents.listedPages, { held: [], opened: [], asking: [HELD] });

    expect([before, listings.keepsAsking(HELD, "links"), listings.keepsAsking(OTHER, "links"), listings.keepsAsking(OTHER, "workspace-1")]).toEqual([true, true, false, true]);
    listings.close();
  });
});
