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
  let showUnusedAsync: ReturnType<typeof vi.fn<(pages: readonly string[]) => Promise<boolean>>>;
  let reopenLastAsync: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  let settleArrivalsAsync: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let tabs: StartTabs;

  beforeEach(() => {
    context = new WindowContext();
    openTab = vi.fn<() => void>(() => void (context.openDocuments = ["page-1"]));
    showUnusedAsync = vi.fn<(pages: readonly string[]) => Promise<boolean>>(() => Promise.resolve(false));
    reopenLastAsync = vi.fn<() => Promise<boolean>>(() => Promise.resolve(false));
    settleArrivalsAsync = vi.fn<() => Promise<void>>(() => Promise.resolve());
    tabs = new StartTabs(context, openTab, showUnusedAsync, reopenLastAsync, settleArrivalsAsync);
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

  it("opens a new tab at the start of a window without one in an app that is a browser, though the person wants none after the last one closed", async () => {
    context.answer("isBrowserApp", true);
    context.settings.set("browser.lastTab", "NoTab");
    await tabs.startAsync();
    const atStart: number = openTab.mock.calls.length;
    await tabs.startAsync();
    context.openDocuments = [];
    await tabs.keepAsync();

    expect([atStart, openTab.mock.calls.length]).toEqual([1, 1]);
  });

  it("brings the tab the last window closed with back at the start of a window without one, and a new tab beside it only where the start asks for one", async () => {
    context.answer("isBrowserApp", true);
    context.settings.set("browser.lastTab", "CloseWindow");
    reopenLastAsync.mockResolvedValue(true);
    await tabs.startAsync();
    const alone: number = openTab.mock.calls.length;
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    await tabs.startAsync();
    const beside: number = openTab.mock.calls.length;
    await tabs.startAsync();
    context.openDocuments = [];
    context.settings.set("browser.lastTab", "NewTab");
    await tabs.keepAsync();

    expect([alone, beside, openTab.mock.calls.length, reopenLastAsync.mock.calls.length]).toEqual([0, 1, 3, 2]);
  });

  it("opens a new tab when the last window's tab can't come back, which it logs, and none once the part closed meanwhile", async () => {
    context.answer("isBrowserApp", true);
    reopenLastAsync.mockRejectedValueOnce(new Error("gone"));
    await tabs.startAsync();
    const opened: number = openTab.mock.calls.length;
    context.openDocuments = [];
    reopenLastAsync.mockImplementationOnce(() => {
      tabs.close();
      return Promise.resolve(false);
    });
    await tabs.startAsync();

    expect([opened, openTab.mock.calls.length, context.logs]).toEqual([1, 1, ["The tab the last window closed with didn't come back: Error."]]);
  });

  it.each([["none came back", () => Promise.resolve(false)], ["it can't come back", () => Promise.reject(new Error("gone"))]] as const)(
    "opens no new tab beside one that opened while the last window's tab was asked for, though %s", async (_name, answerAsync) => {
      context.answer("isBrowserApp", true);
      const asked: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      reopenLastAsync.mockImplementation(() => asked.promise.then(answerAsync));
      const starting: Promise<void> = tabs.startAsync();
      await vi.waitFor(() => expect(reopenLastAsync).toHaveBeenCalled());
      context.openDocuments = ["shortcut"];
      asked.resolve();
      await starting;

      expect(openTab).not.toHaveBeenCalled();
    });

  it("waits for a tab about to open before it opens a new one, and opens none once the tabs can't be read again", async () => {
    context.answer("isBrowserApp", true);
    settleArrivalsAsync.mockImplementationOnce(() => {
      context.openDocuments = ["link"];
      return Promise.resolve();
    });
    await tabs.startAsync();
    context.openDocuments = [];
    settleArrivalsAsync.mockImplementationOnce(() => {
      context.openDocuments = null;
      return Promise.resolve();
    });
    await tabs.startAsync();

    expect(openTab).not.toHaveBeenCalled();
  });

  it("opens one new tab once every tab is closed, however many close at once, the history and the bookmarks among them", async () => {
    context.settings.set("browser.lastTab", "NewTab");

    context.closeByPerson("history", "browser.history");
    context.closeByPerson("bookmarks", "browser.bookmarks");
    await Promise.all([tabs.keepAsync(), tabs.keepAsync()]);

    expect(openTab).toHaveBeenCalledTimes(1);
  });

  it("opens a new tab beside the ones that came back when the start asks for one, and one alone when it keeps a tab open too", async () => {
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    context.openDocuments = ["page-0"];
    await tabs.startAsync();
    const beside: number = openTab.mock.calls.length;
    context.settings.set("browser.lastTab", "NewTab");
    context.openDocuments = [];
    await tabs.startAsync();

    expect([beside, openTab.mock.calls.length]).toEqual([1, 2]);
  });

  it("brings an unused new tab that came back to the front instead of opening another, and opens one when that can't be told, which it logs", async () => {
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    context.openDocuments = ["page-0", "page-1"];
    showUnusedAsync.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error("gone"));
    await tabs.startAsync();
    const reused: number = openTab.mock.calls.length;
    await tabs.startAsync();

    expect([reused, openTab.mock.calls.length, showUnusedAsync.mock.calls, context.logs])
      .toEqual([0, 1, [[["page-0", "page-1"]], [["page-0", "page-1"]]], ["Whether an unused new tab came back wasn't read, so another one opens: Error."]]);
  });

  it("opens nothing once the part closed while it looked for an unused new tab", async () => {
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    showUnusedAsync.mockImplementationOnce(() => {
      tabs.close();
      return Promise.resolve(false);
    });
    await tabs.startAsync();

    expect(openTab).not.toHaveBeenCalled();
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
