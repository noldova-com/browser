/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryList } from "../../../src/app/services/history-list.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const NOON: number = new Date(2026, 11, 24, 12).getTime();

function visitOf(id: number, host: string = "example.com"): JsonObject {
  return { id, url: `https://${host}/${id}`, title: `Page ${id}`, visitedAt: NOON - id };
}

describe("HistoryList", () => {
  let context: WindowContext;
  let kept: readonly JsonObject[];
  let answer: (parameters: JsonValue) => Promise<JsonValue>;
  let list: HistoryList;

  function ids(): number[] {
    return list.days().flatMap(t => t.entries.map(u => u.id));
  }

  function asked(): JsonValue[] {
    return context.requests.filter(t => t.method === BrowserMethods.readHistory).map(t => t.parameters);
  }

  async function passAsync(milliseconds: number = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
  }

  // Two entries at a time, as the runtime part gives 200.
  function answerKept(parameters: JsonValue): Promise<JsonValue> {
    const { before } = parameters as { before: { id: number } | null };
    const start: number = Object.isNull(before) ? 0 : kept.findIndex(t => t["id"] === before.id) + 1;
    return Promise.resolve({ visits: kept.slice(start, start + 2), icons: [{ host: "example.com", image: "data:image/png;base64,AA==" }], hasMore: kept.length > start + 2 });
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOON });
    context = new WindowContext();
    kept = [visitOf(1), visitOf(2), visitOf(3, "other.example"), visitOf(4), visitOf(5)];
    answer = answerKept;
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readHistory ? answer(parameters) : declared(method, parameters);
    list = new HistoryList(context);
    await passAsync();
  });

  afterEach(() => {
    list.close();
    vi.useRealTimers();
  });

  it("reads the first part, and on request the next one", async () => {
    const first: readonly unknown[] = [ids(), list.hasMore(), list.isRead(), list.days()[0]?.entries[0]?.image];
    await list.showMoreAsync();
    const second: readonly unknown[] = [ids(), list.hasMore()];
    await list.showMoreAsync();

    expect([first, second, ids(), list.hasMore()]).toEqual([[[1, 2], true, true, "data:image/png;base64,AA=="], [[1, 2, 3, 4], true], [1, 2, 3, 4, 5], false]);
  });

  it("searches once the person pauses, from the first part on, and says which words the entries hold", async () => {
    await list.showMoreAsync();
    list.search("pa");
    list.search("page");
    await passAsync(149);
    const before: readonly unknown[] = [asked().length, list.shownWords()];
    await passAsync(1);

    expect([before, asked().length, asked().at(-1), list.shownWords(), ids()]).toEqual([[3, ""], 4, { text: "page", before: null }, "page", [1, 2]]);
  });

  it("reads again once after several pages changed the history, as many entries as it shows", async () => {
    await list.showMoreAsync();
    kept = [visitOf(9), ...kept];
    context.emit(BrowserEvents.historyChanged, null);
    await passAsync(200);
    context.emit(BrowserEvents.historyChanged, null);
    await passAsync(50);

    expect([asked().length, ids()]).toEqual([5, [9, 1, 2, 3]]);
  });

  it("leaves out an entry, a site or all of it as soon as it's removed, and takes no answer from before", async () => {
    await list.showMoreAsync();
    await list.removeAsync(1);
    const one: number[] = ids();
    await list.removeSiteAsync("other.example");
    const site: number[] = ids();
    const { promise, resolve } = Promise.withResolvers<JsonValue>();
    answer = () => promise;
    context.emit(BrowserEvents.historyChanged, null);
    await passAsync(250);
    await list.clearAsync();
    resolve({ visits: [visitOf(1)], icons: [], hasMore: false });
    await passAsync();
    const cleared: number[] = ids();
    answer = () => Promise.resolve({ visits: [], icons: [], hasMore: false });
    await passAsync(250);

    expect([one, site, cleared, ids()]).toEqual([[2, 3, 4], [2, 4], [], []]);
    expect(context.requests.filter(t => t.method !== BrowserMethods.readHistory)).toEqual([
      expect.objectContaining({ method: "browser.removeVisit", parameters: { id: 1 } }), expect.objectContaining({ method: "browser.removeSiteVisits", parameters: { host: "other.example" } }),
      expect.objectContaining({ method: "browser.clearHistory", parameters: null })
    ]);
  });

  it("says that it couldn't read, logs only the kind, keeps what it has, and goes on with the next answer", async () => {
    answer = () => Promise.reject(new RangeError("https://secret.example/"));
    list.search("secret");
    await passAsync(150);
    const failed: readonly unknown[] = [list.hasFailed(), ids(), context.logs];
    answer = answerKept;
    list.search("");
    await passAsync(150);

    expect([failed, list.hasFailed()]).toEqual([[true, [1, 2], ["The history wasn't read: RangeError."]], false]);
  });

  it("says nothing about a failure of a read that a later one replaced", async () => {
    const { promise, reject } = Promise.withResolvers<JsonValue>();
    answer = () => promise;
    list.search("a");
    await passAsync(150);
    answer = answerKept;
    list.search("b");
    await passAsync(150);
    reject(new RangeError("late"));
    await passAsync();

    expect([list.hasFailed(), ids()]).toEqual([false, [1, 2]]);
  });

  it("follows the setting and the days", async () => {
    const before: readonly unknown[] = [list.isSaving(), list.today(), list.yesterday()];
    context.settings.set("browser.saveHistory", false);
    context.raiseSettingChanged("browser.saveHistory", false, null, true);
    await passAsync(12 * 3_600_000);
    const next: number = list.today();
    await passAsync(24 * 3_600_000);

    expect(before).toEqual([true, new Date(2026, 11, 24).getTime(), new Date(2026, 11, 23).getTime()]);
    expect([list.isSaving(), next, list.today()]).toEqual([false, new Date(2026, 11, 25).getTime(), new Date(2026, 11, 26).getTime()]);
  });

  it("reads nothing more when it closed before an entry, a site or all of it was removed", async () => {
    const { promise, resolve } = Promise.withResolvers<JsonValue>();
    context.answerRequest = () => promise;
    const removals: readonly Promise<void>[] = [list.removeAsync(1), list.removeSiteAsync("other.example"), list.clearAsync()];
    list.close();
    resolve(null);
    await Promise.all(removals);
    const timers: number = vi.getTimerCount();
    await passAsync(250);

    expect([timers, asked().length, context.requests.length]).toEqual([0, 1, 4]);
  });

  it("stops once it's closed", async () => {
    context.emit(BrowserEvents.historyChanged, null);
    list.close();
    await passAsync(24 * 3_600_000);

    expect([asked().length, context.listenersOf(BrowserEvents.historyChanged), vi.getTimerCount()]).toEqual([1, 0, 0]);
  });
});
