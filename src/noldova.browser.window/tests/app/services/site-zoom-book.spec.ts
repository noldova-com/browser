/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SiteZoomBook } from "../../../src/app/services/site-zoom-book.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("SiteZoomBook", () => {
  const SAVE_HISTORY: string = "browser.saveHistory";
  const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
  let context: WindowContext;
  let kept: ReadonlyMap<string, JsonValue>;
  let told: number;
  let book: SiteZoomBook;

  function reads(): number {
    return context.requests.filter(t => t.method === BrowserMethods.readSiteZooms).length;
  }

  beforeEach(() => {
    context = new WindowContext();
    kept = new Map<string, JsonValue>([["links", { hosts: { "docs.example": 1.5 } }], ["workspace-1", { hosts: {} }]]);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readSiteZooms
      ? Promise.resolve(kept.get(String(Object.values(Object(parameters))[0])) ?? null) : declared(method, parameters);
    told = 0;
    book = new SiteZoomBook(context, () => told++);
  });

  it("reads each workspace's zooms once before its first page, and all of them again as the runtime part tells of a change, until it closes", async () => {
    await Promise.all([book.prepareAsync("links"), book.prepareAsync("links"), book.prepareAsync("workspace-1")]);
    const first: unknown[] = [book.hostsOf("links"), book.hostsOf("workspace-1"), book.hostsOf("workspace-2"), reads()];

    kept = new Map<string, JsonValue>([["links", { hosts: {} }], ["workspace-1", { hosts: { "docs.example": 2 } }]]);
    context.emit(BrowserEvents.siteZoomsChanged, null);
    await vi.waitFor(() => expect(book.hostsOf("workspace-1")).toEqual(new Map([["docs.example", 2]])));

    expect(first).toEqual([new Map([["docs.example", 1.5]]), new Map(), new Map(), 2]);
    expect([book.hostsOf("links"), reads(), told, context.logs]).toEqual([new Map(), 4, 4, []]);
    book.close();
    expect(context.listenersOf(BrowserEvents.siteZoomsChanged)).toBe(0);
  });

  it("has no zooms while the history isn't saved, and tells of the setting's change", async () => {
    await book.prepareAsync("links");
    told = 0;

    context.settings.set(SAVE_HISTORY, false);
    context.raiseSettingChanged(SAVE_HISTORY, false, null, true);

    expect([book.hostsOf("links"), told]).toEqual([null, 1]);
  });

  it("follows the person's zoom at once, asks the runtime part to keep it, and then takes what it kept", async () => {
    await book.prepareAsync("links");

    book.remember(INSTANCE, "links", "other.example", 1.25);
    const zoomed: unknown = book.hostsOf("links");
    book.remember(INSTANCE, "links", "docs.example", null);
    const reset: unknown = book.hostsOf("links");
    await vi.waitFor(() => expect(book.hostsOf("links")).toEqual(new Map([["docs.example", 1.5]])));

    expect([zoomed, reset]).toEqual([new Map([["docs.example", 1.5], ["other.example", 1.25]]), new Map([["other.example", 1.25]])]);
    expect(context.requests.filter(t => t.method === BrowserMethods.rememberZoom).map(t => t.parameters))
      .toEqual([{ instance: INSTANCE, host: "other.example", zoom: 1.25 }, { instance: INSTANCE, host: "docs.example" }]);
  });

  it("has no zooms once the runtime part can't keep them, so each page keeps its own, and has them again after", async () => {
    await book.prepareAsync("links");
    kept = new Map<string, JsonValue>([["links", { hosts: null }]]);
    book.remember(INSTANCE, "links", "docs.example", 2);
    await vi.waitFor(() => expect(book.hostsOf("links")).toBeNull());

    kept = new Map<string, JsonValue>([["links", { hosts: { "docs.example": 1.5 } }]]);
    context.emit(BrowserEvents.siteZoomsChanged, null);

    await vi.waitFor(() => expect(book.hostsOf("links")).toEqual(new Map([["docs.example", 1.5]])));
  });

  it("follows the runtime part in every window, once it can't keep zooms and once it can again", async () => {
    const other: SiteZoomBook = new SiteZoomBook(context, () => undefined);
    await Promise.all([book.prepareAsync("links"), other.prepareAsync("links")]);
    const zooms: ReadonlyMap<string, JsonValue> = kept;

    kept = new Map<string, JsonValue>([["links", { hosts: null }]]);
    context.emit(BrowserEvents.siteZoomsChanged, null);
    await vi.waitFor(() => expect([book.hostsOf("links"), other.hostsOf("links")]).toEqual([null, null]));
    kept = zooms;
    context.emit(BrowserEvents.siteZoomsChanged, null);

    const hosts: ReadonlyMap<string, number> = new Map([["docs.example", 1.5]]);
    await vi.waitFor(() => expect([book.hostsOf("links"), other.hostsOf("links")]).toEqual([hosts, hosts]));
  });

  it("leaves what was read before the person's latest change", async () => {
    let answer: (value: JsonValue) => void = () => undefined;
    context.answerRequest = method => method === BrowserMethods.readSiteZooms ? new Promise<JsonValue>(resolve => { answer = resolve; }) : new Promise<JsonValue>(() => undefined);
    const reading: Promise<void> = book.prepareAsync("links");

    book.remember(INSTANCE, "links", "docs.example", 2);
    answer({ hosts: { "docs.example": 1.5 } });
    await reading;

    expect(book.hostsOf("links")).toEqual(new Map([["docs.example", 2]]));
  });

  it("has a workspace's zooms once their first reading ends, also when the person zoomed a page of another workspace meanwhile", async () => {
    await book.prepareAsync("links");
    let answer: (value: JsonValue) => void = () => undefined;
    context.answerRequest = method => method === BrowserMethods.readSiteZooms ? new Promise<JsonValue>(resolve => { answer = resolve; }) : new Promise<JsonValue>(() => undefined);
    const reading: Promise<void> = book.prepareAsync("workspace-1");

    book.remember(INSTANCE, "links", "docs.example", 2);
    answer({ hosts: { "docs.example": 1.25 } });
    await reading;

    expect([book.hostsOf("workspace-1"), book.hostsOf("links")]).toEqual([new Map([["docs.example", 1.25]]), new Map([["docs.example", 2]])]);
  });

  it("logs zooms it couldn't read and one that wasn't kept", async () => {
    await book.prepareAsync("links");
    kept = new Map<string, JsonValue>();
    const isRead: boolean = await book.readAsync();
    context.answerRequest = () => Promise.reject(new TypeError("Disconnected."));

    book.remember(INSTANCE, "links", "docs.example", 2);
    await vi.waitFor(() => expect(context.logs).toHaveLength(3));

    expect(isRead).toBe(false);
    expect(context.logs).toEqual(["The zoom of the sites the person zoomed wasn't read: SiteZoomsMalformedException.", "The zoom the person gave a site wasn't kept: TypeError.",
      "The zoom of the sites the person zoomed wasn't read: TypeError."]);
  });
});
