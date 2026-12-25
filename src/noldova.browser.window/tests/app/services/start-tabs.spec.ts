/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { StartTabs } from "../../../src/app/services/start-tabs.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("StartTabs", () => {
  let context: WindowContext;
  let openTab: ReturnType<typeof vi.fn<() => void>>;
  let tabs: StartTabs;

  beforeEach(() => {
    context = new WindowContext();
    openTab = vi.fn<() => void>(() => void (context.openDocuments = ["page-1"]));
    tabs = new StartTabs(context, openTab);
  });

  it("opens nothing at the start or after the last tab closed, as the settings are", async () => {
    await tabs.startAsync();
    await tabs.keepAsync();
    context.closeByPerson("history", "browser.history");
    await tabs.keepAsync();

    expect([openTab.mock.calls.length, context.logs]).toEqual([0, []]);
  });

  it("opens a new tab at the start while it keeps one open and none came back, and none beside a page, the history or the bookmarks", async () => {
    context.settings.set("browser.lastTab", "NewTab");
    await tabs.startAsync();
    const alone: number = openTab.mock.calls.length;
    await tabs.startAsync();
    context.openDocuments = [];
    context.openLists.set("browser.history", ["history"]);
    await tabs.startAsync();
    context.openLists.clear();
    context.openLists.set("browser.bookmarks", ["bookmarks"]);
    await tabs.startAsync();

    expect([alone, openTab.mock.calls.length]).toEqual([1, 1]);
  });

  it("opens one new tab once every tab is closed, however many close at once, the history and the bookmarks among them", async () => {
    context.settings.set("browser.lastTab", "NewTab");

    context.closeByPerson("history", "browser.history");
    context.closeByPerson("bookmarks", "browser.bookmarks");
    await Promise.all([tabs.keepAsync(), tabs.keepAsync()]);

    expect(openTab).toHaveBeenCalledTimes(1);
  });

  it("opens a new tab beside the ones that came back when the start asks for one, and one alone when it keeps a tab open too", async () => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openDocuments = ["page-0"];
    await tabs.startAsync();
    const beside: number = openTab.mock.calls.length;
    context.settings.set("browser.lastTab", "NewTab");
    context.openDocuments = [];
    await tabs.startAsync();

    expect([beside, openTab.mock.calls.length]).toEqual([1, 2]);
  });

  it("opens nothing while the saved tabs aren't known, once the part closed, or when the tabs can't be read, which it logs", async () => {
    context.settings.set("browser.lastTab", "NewTab");
    context.openDocuments = null;
    await tabs.keepAsync();
    context.openDocuments = new Error("gone");
    await tabs.keepAsync();
    context.openDocuments = [];
    const closing: Promise<void> = tabs.keepAsync();
    tabs.close();
    await closing;

    expect([openTab.mock.calls.length, context.logs, context.closeListenerCount]).toEqual([0, ["The window's open tabs weren't read, so no new tab opened: Error."], 0]);
  });

  it("logs a new tab that didn't open, and tries again after the next close", async () => {
    context.settings.set("browser.lastTab", "NewTab");
    openTab.mockImplementationOnce(() => {
      throw new Error("refused");
    });
    await tabs.keepAsync();
    await tabs.keepAsync();

    expect([openTab.mock.calls.length, context.logs]).toEqual([2, ["The new page didn't open: Error."]]);
  });
});
