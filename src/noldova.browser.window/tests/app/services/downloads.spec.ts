/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewDownload, WebViewDownloadFailure, WebViewDownloadState } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { Downloads } from "../../../src/app/services/downloads.ts";
import { DownloadValues } from "../../fixtures/download-values.fixture.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Downloads", () => {
  let context: WindowContext;
  let downloads: Downloads;
  let changes: string[];
  let page: string | null;

  function raise(...raised: readonly WebViewDownload[]): void {
    for (const download of raised)
      context.webViews.raiseDownload(download);
  }

  function ids(): readonly string[] {
    return downloads.rows().map(t => t.id);
  }

  beforeEach(() => {
    context = new WindowContext();
    changes = [];
    page = DownloadValues.page;
    downloads = new Downloads(context, view => view === "view-1" ? page : null, t => changes.push(t.id));
  });

  it("shows the newest first, each in its place as it goes on, with the page its tab showed when it started", () => {
    raise(DownloadValues.of(WebViewDownloadState.Progressing, "a"), DownloadValues.of(WebViewDownloadState.Progressing, "b"));
    page = "https://other.example/";
    raise(DownloadValues.of(WebViewDownloadState.Completed, "a"), DownloadValues.of(WebViewDownloadState.Waiting, "c", "c.zip", "view-2"));

    expect([downloads.rows().map(t => [t.id, t.state, t.page]), changes]).toEqual([
      [["c", "Waiting", null], ["b", "Progressing", DownloadValues.page], ["a", "Completed", DownloadValues.page]], ["a", "b", "a", "c"]]);
  });

  it("puts what the window downloaded before below what it heard meanwhile, and keeps what it heard", async () => {
    context.webViews.answer("downloadsAsync", () => Promise.resolve([DownloadValues.of(WebViewDownloadState.Completed, "a"), DownloadValues.of(WebViewDownloadState.Progressing, "b")]));
    raise(DownloadValues.of(WebViewDownloadState.Completed, "b"), DownloadValues.of(WebViewDownloadState.Progressing, "c"));
    downloads.takeAnnouncements();

    await downloads.readAsync();

    expect([downloads.rows().map(t => [t.id, t.state]), downloads.announcements()]).toEqual([[["c", "Progressing"], ["b", "Completed"], ["a", "Completed"]], []]);
  });

  it("logs when the earlier ones can't be read, and goes on with the new ones", async () => {
    context.webViews.answer("downloadsAsync", () => Promise.reject(new TypeError("No.")));

    await downloads.readAsync();
    raise(DownloadValues.of(WebViewDownloadState.Progressing));

    expect([context.logs, ids()]).toEqual([["This window's earlier downloads can't be listed: TypeError."], ["download-1"]]);
  });

  it("measures all that runs together, and nothing while one's size isn't known", () => {
    const measured: unknown[] = [[downloads.isMoving(), downloads.fraction()]];
    raise(DownloadValues.sized(WebViewDownloadState.Progressing, 10, 100, "a"), DownloadValues.sized(WebViewDownloadState.Paused, 200, 300, "b"), DownloadValues.of(WebViewDownloadState.Waiting, "c"));
    measured.push([downloads.isMoving(), downloads.fraction()]);
    raise(DownloadValues.sized(WebViewDownloadState.Progressing, 5, 0, "d"));
    measured.push([downloads.isMoving(), downloads.fraction()]);

    expect(measured).toEqual([[false, null], [true, 0.525], [true, null]]);
  });

  it("says that one asks, starts, ends or fails, once, and nothing of what the person did to it", () => {
    raise(DownloadValues.of(WebViewDownloadState.Waiting), DownloadValues.of(WebViewDownloadState.Progressing), DownloadValues.of(WebViewDownloadState.Progressing),
      DownloadValues.of(WebViewDownloadState.Paused), DownloadValues.of(WebViewDownloadState.Progressing), DownloadValues.of(WebViewDownloadState.Completed),
      DownloadValues.of(WebViewDownloadState.Cancelled, "b"));
    const said: readonly string[] = downloads.takeAnnouncements();
    raise(DownloadValues.failed(WebViewDownloadFailure.DiskFull));

    expect([said, downloads.takeAnnouncements(), downloads.takeAnnouncements()]).toEqual([
      ["docs.example.com wants to download report.pdf. Open Downloads to answer.", "Downloading report.pdf.", "Downloaded report.pdf."], ["report.pdf wasn't downloaded. The disk is full."], []]);
  });

  it("says each time one is interrupted, also right after a resume, and what was found since", () => {
    raise(DownloadValues.of(WebViewDownloadState.Progressing), DownloadValues.interrupted(), DownloadValues.interrupted(), DownloadValues.of(WebViewDownloadState.Progressing), DownloadValues.interrupted(),
      DownloadValues.interrupted(WebViewDownloadFailure.DiskFull));

    expect(downloads.takeAnnouncements()).toEqual(["Downloading report.pdf.", "report.pdf: The download was interrupted. Open Downloads to resume it.",
      "report.pdf: The download was interrupted. Open Downloads to resume it.", "report.pdf: The disk is full. Open Downloads to resume it."]);
  });

  it("opens the list for a tab's own question, once", () => {
    raise(DownloadValues.of(WebViewDownloadState.Waiting, "a"), DownloadValues.of(WebViewDownloadState.Progressing, "b", "b.zip", "view-2"));

    expect([downloads.waitingIn("view-1"), downloads.waitingIn("view-2"), downloads.takeQuestion("a"), downloads.takeQuestion("a")]).toEqual(["a", null, true, false]);
  });

  it("asks Noldova Desktop for what the person chose, and logs when it doesn't answer", async () => {
    const calls: string[] = [];
    const answer = (name: string) => (id: string): Promise<boolean> => {
      calls.push(`${name} ${id}`);
      return Promise.resolve(true);
    };
    context.webViews.answer("allowDownloadAsync", answer("allow"));
    context.webViews.answer("pauseDownloadAsync", answer("pause"));
    context.webViews.answer("resumeDownloadAsync", answer("resume"));
    context.webViews.answer("openDownloadAsync", answer("open"));
    context.webViews.answer("showDownloadAsync", answer("show"));
    context.webViews.answer("cancelDownloadAsync", () => Promise.reject(new TypeError("No.")));

    await downloads.allowAsync("a");
    await downloads.pauseAsync("a");
    await downloads.resumeAsync("a");
    await downloads.openAsync("a");
    await downloads.showInFolderAsync("a");
    await downloads.cancelAsync("a");

    expect([calls, context.logs, downloads.announcements()]).toEqual([["allow a", "pause a", "resume a", "open a", "show a"], ["Noldova Desktop didn't answer for a download: TypeError."], []]);
  });

  it("offers only the folder of a file Noldova Desktop doesn't open, and says so, as it does for one that's gone", async () => {
    context.webViews.answer("openDownloadAsync", () => Promise.resolve(false));
    context.webViews.answer("showDownloadAsync", () => Promise.resolve(false));
    raise(DownloadValues.of(WebViewDownloadState.Completed, "a", "setup.exe"), DownloadValues.of(WebViewDownloadState.Completed, "b"));
    downloads.takeAnnouncements();

    await downloads.openAsync("a");
    await downloads.showInFolderAsync("a");

    expect([downloads.rows().map(t => [t.id, t.canOpen, t.canShowInFolder]), downloads.takeAnnouncements()]).toEqual([[["b", true, true], ["a", false, true]],
      ["This file can't be opened from here. Show it in its folder instead.", "The file couldn't be shown. It may have been moved or deleted."]]);
  });

  it("notes on the row that its file couldn't be shown, until it is", async () => {
    raise(DownloadValues.of(WebViewDownloadState.Completed, "a"), DownloadValues.of(WebViewDownloadState.Completed, "b"));
    const noted: unknown[] = [];
    for (const show of [() => Promise.resolve(false), () => Promise.reject(new TypeError("No.")), () => Promise.resolve(true)]) {
      context.webViews.answer("showDownloadAsync", show);
      await downloads.showInFolderAsync("a");
      noted.push(downloads.rows().map(t => [t.id, t.isNotShown, t.canShowInFolder]));
    }

    expect(noted).toEqual([[["b", false, true], ["a", true, true]], [["b", false, true], ["a", true, true]], [["b", false, true], ["a", false, true]]]);
  });

  it.each([[true, false], [false, true]])("takes the later of two tries to show a file, whichever answer comes first, and another file's by itself", async (isFirst, isLater) => {
    raise(DownloadValues.of(WebViewDownloadState.Completed, "a"), DownloadValues.of(WebViewDownloadState.Completed, "b"));
    const noted: unknown[] = [];
    for (const order of [[0, 1], [1, 0]]) {
      const answers: PromiseWithResolvers<boolean>[] = [Promise.withResolvers<boolean>(), Promise.withResolvers<boolean>()];
      const waiting: PromiseWithResolvers<boolean>[] = [...answers];
      context.webViews.answer("showDownloadAsync", id => id === "b" ? Promise.resolve(false) : waiting.shift()?.promise ?? Promise.reject(new TypeError("No.")));
      const tries: readonly Promise<void>[] = [downloads.showInFolderAsync("a"), downloads.showInFolderAsync("a")];
      await downloads.showInFolderAsync("b");
      for (const index of order) {
        answers[index]?.resolve(index === 0 ? isFirst : isLater);
        await tries[index];
      }
      noted.push([downloads.rows().map(t => [t.id, t.isNotShown]), downloads.takeAnnouncements().filter(t => t.startsWith("The file couldn't be shown.")).length]);
    }

    const expected: readonly unknown[] = [[["b", true], ["a", !isLater]], isLater ? 1 : 2];
    expect(noted).toEqual([expected, expected]);
  });

  it("clears the ended ones alone, and keeps one Noldova Desktop keeps", async () => {
    context.webViews.answer("removeDownloadAsync", id => Promise.resolve(id !== "kept"));
    raise(DownloadValues.of(WebViewDownloadState.Completed, "a"), DownloadValues.of(WebViewDownloadState.Cancelled, "kept"), DownloadValues.of(WebViewDownloadState.Progressing, "b"),
      DownloadValues.of(WebViewDownloadState.Waiting, "c"));
    const before: boolean = downloads.hasEnded();

    await downloads.clearAsync();

    expect([before, ids()]).toEqual([true, ["c", "b", "kept"]]);
  });

  it("hears nothing more once it closes", () => {
    raise(DownloadValues.of(WebViewDownloadState.Progressing));

    downloads.close();
    raise(DownloadValues.of(WebViewDownloadState.Progressing, "b"));

    expect([ids(), downloads.announcements(), changes]).toEqual([[], [], ["download-1"]]);
  });
});
