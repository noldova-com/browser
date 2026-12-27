/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewDownload, WebViewDownloadFailure, WebViewDownloadState } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { DownloadRow } from "../../../src/app/models/download-row.ts";
import { Resources } from "../../../src/resources.ts";
import { DownloadValues } from "../../fixtures/download-values.fixture.ts";

describe("DownloadRow", () => {
  function detail(download: WebViewDownload, page: string | null = DownloadValues.page): string {
    return Resources.formatDownloadDetail(new DownloadRow(download, page));
  }

  it.each([
    ["\u202Egnp.exe", "gnp.exe"],
    ["\u2066a\u0000b\n.pdf\u2069", "ab.pdf"],
    ["\u200F", "Unnamed file"]
  ])("leaves out of the name what shows nothing or turns the text: %j", (name, shown) => {
    expect(new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed, "download-1", name), null).name).toBe(shown);
  });

  it.each([
    ["a-very-long-report-name-of-the-year.pdf", "a-very-long-report-name-of-", "the-year.pdf"],
    ["a.pdf", "", "a.pdf"],
    ["summary-👩‍👩‍👧-e\u0301t.pdf", "summa", "ry-👩👩👧-e\u0301t.pdf"]
  ])("keeps the ending of the name %s whole, and never cuts within a character", (name, start, end) => {
    const row: DownloadRow = new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed, "download-1", name), null);

    expect([row.nameStart + row.nameEnd, row.nameEnd.endsWith(".pdf"), row.nameStart === "" || !/^\p{M}/u.test(row.nameEnd)]).toEqual([start + end, true, true]);
  });

  it.each([
    [512, 0, "512 bytes"], [1, 0, "1 byte"], [0, 0, "0 bytes"], [4_830_000, 0, "4.8 MB"], [12_000_000, 48_000_000, "12 of 48 MB"], [400_000, 4_800_000, "0.4 of 4.8 MB"],
    [999_999, 0, "1 MB"], [3_000_000_000_000_000, 0, "3,000 TB"]
  ])("says how much is here for %d of %d bytes: %s", (received, total, text) => {
    expect(detail(DownloadValues.sized(WebViewDownloadState.Progressing, received, total))).toBe(text);
  });

  it("says what each state means", () => {
    const states: readonly WebViewDownloadState[] = [WebViewDownloadState.Waiting, WebViewDownloadState.Paused, WebViewDownloadState.Completed, WebViewDownloadState.Cancelled];

    expect(states.map(t => detail(DownloadValues.of(t)))).toEqual(["docs.example.com wants to download this", "Paused, 12 of 48 MB", "48 MB, docs.example.com", "Cancelled"]);
  });

  it.each([
    ["https://files.example.net/report.pdf", DownloadValues.page, "docs.example.com wants to download this from files.example.net"],
    ["blob:https://docs.example.com/0f8f", DownloadValues.page, "docs.example.com wants to download this"],
    ["https://files.example.net/report.pdf", null, "files.example.net wants to download this"],
    ["data:text/plain,a", null, "This page wants to download this"],
    ["no address", null, "This page wants to download this"]
  ])("names the page's site, and the file's when it's another one: %s on %s", (address, page, text) => {
    expect(detail(DownloadValues.from(address), page)).toBe(text);
  });

  it("names the file's site for a finished one with no page, and only the size with neither", () => {
    expect([detail(DownloadValues.of(WebViewDownloadState.Completed), null), detail(DownloadValues.from("data:text/plain,a", WebViewDownloadState.Completed), null)])
      .toEqual(["48 MB, docs.example.com", "0 bytes"]);
  });

  it("says why one failed, and where a kept file is", () => {
    const failures: readonly WebViewDownload[] = [DownloadValues.failed(WebViewDownloadFailure.DiskFull), DownloadValues.failed(WebViewDownloadFailure.NotSaved),
      DownloadValues.failed(WebViewDownloadFailure.Kept, "/downloads/.download-a/report.pdf"), DownloadValues.failed(WebViewDownloadFailure.Kept), DownloadValues.failed(WebViewDownloadFailure.Stopped)];

    expect(failures.map(t => detail(t))).toEqual(["The disk is full.", "The file couldn't be saved in its folder.",
      "The file couldn't be moved into its folder. It's kept in /downloads/.download-a/report.pdf", "The file couldn't be moved into its folder.", "The download stopped."]);
  });

  it("says that a failed one stopped when Noldova Desktop names no other reason", () => {
    expect(detail(DownloadValues.of(WebViewDownloadState.Failed))).toBe("The download stopped.");
  });

  it("says that a finished one can't be opened from here once that was refused", () => {
    expect(Resources.formatDownloadDetail(new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed), DownloadValues.page).refuseOpen()))
      .toBe("This file can't be opened from here. Show it in its folder instead.");
  });

  it("says that a finished or a kept file couldn't be shown, also once it can't be opened from here, and what it was before once it's shown", () => {
    const finished: DownloadRow = new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed), DownloadValues.page);
    const kept: DownloadRow = new DownloadRow(DownloadValues.failed(WebViewDownloadFailure.Kept), DownloadValues.page);
    const missing: readonly DownloadRow[] = [finished.noteShown(false), finished.refuseOpen().noteShown(false), finished.noteShown(false).refuseOpen(), kept.noteShown(false),
      finished.noteShown(false).with(finished.download)];

    expect(new Set(missing.map(t => Resources.formatDownloadDetail(t)))).toEqual(new Set(["The file couldn't be shown. It may have been moved or deleted."]));
    expect(Resources.formatDownloadDetail(finished.noteShown(false).noteShown(true))).toBe(Resources.formatDownloadDetail(finished));
  });

  it("still names the place of a kept file that couldn't be shown, and says what it said before once it's shown", () => {
    const kept: DownloadRow = new DownloadRow(DownloadValues.failed(WebViewDownloadFailure.Kept, "/downloads/.download-a/report.pdf"), DownloadValues.page);
    const refused: DownloadRow = new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed), DownloadValues.page).refuseOpen();

    expect(Resources.formatDownloadDetail(kept.noteShown(false))).toBe("The file couldn't be shown. It may have been moved or deleted. It was kept in /downloads/.download-a/report.pdf");
    expect([kept, refused].map(t => Resources.formatDownloadDetail(t.noteShown(false).noteShown(true)))).toEqual([kept, refused].map(t => Resources.formatDownloadDetail(t)));
  });

  it("says that one was interrupted, not paused, and that the disk is full when it is", () => {
    expect([DownloadValues.interrupted(), DownloadValues.interrupted(WebViewDownloadFailure.DiskFull)].map(t => detail(t))).toEqual(["The download was interrupted. 12 of 48 MB", "The disk is full. 12 of 48 MB"]);
  });

  it("offers a file's folder once it's finished or kept, and the page again after a failure only when the page is known", () => {
    const rows: readonly DownloadRow[] = [new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed), DownloadValues.page), new DownloadRow(DownloadValues.of(WebViewDownloadState.Completed), null).refuseOpen(),
      new DownloadRow(DownloadValues.failed(WebViewDownloadFailure.Kept), DownloadValues.page), new DownloadRow(DownloadValues.failed(WebViewDownloadFailure.Stopped), null)];

    expect(rows.map(t => [t.canOpen, t.canShowInFolder, t.canOpenPage])).toEqual([[true, true, false], [false, true, false], [false, true, true], [false, false, false]]);
  });
});
