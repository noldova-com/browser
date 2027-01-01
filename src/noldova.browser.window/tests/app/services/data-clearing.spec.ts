/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClearingChoice } from "../../../src/app/enums/clearing-choice.ts";
import { HistoryRange } from "../../../src/app/enums/history-range.ts";
import { DataClearing } from "../../../src/app/services/data-clearing.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const NOW: number = new Date(2026, 11, 25, 12).getTime();
const EVERYTHING: readonly ClearingChoice[] = [ClearingChoice.History, ClearingChoice.SiteData, ClearingChoice.SavedFiles, ClearingChoice.Answers];

describe("DataClearing", () => {
  let context: WindowContext;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    context = new WindowContext();
  });

  afterEach(() => void vi.useRealTimers());

  function notes(): readonly unknown[] {
    return context.callsOf("setSettingNote").map(([setting, note]) => [setting, note]);
  }

  function requests(): readonly (readonly unknown[])[] {
    return context.requests.map(t => [t.method, t.parameters]);
  }

  it("clears each choice of the person's own tabs by itself, and says under the setting that what sites saved is deleted only once it is", async () => {
    const saved: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (_method, parameters) => JSON.stringify(parameters).includes("SiteData") ? saved.promise : Promise.resolve(null);
    const clearing: Promise<readonly ClearingChoice[]> = new DataClearing(context, "links").clearAsync(EVERYTHING, HistoryRange.All);
    await vi.waitFor(() => expect(context.requests).toHaveLength(3));
    const meanwhile: readonly unknown[] = notes();
    saved.resolve(null);

    expect(await clearing).toEqual([]);
    expect(requests()).toEqual([[BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }],
      [BrowserMethods.clearBrowsingData, { profileKey: "links", part: "SiteData", since: null }],
      [BrowserMethods.clearBrowsingData, { profileKey: "links", part: "Answers", since: null }]]);
    expect(meanwhile).toEqual([["browser.siteData", "Deleting…"]]);
    expect(notes().slice(1)).toEqual([["browser.siteData", expect.stringMatching(/^Deleted .*\d.*\. An open page may look signed in until you reload it\.$/u)]]);
  });

  it.each([[HistoryRange.Hour, NOW - 3_600_000], [HistoryRange.Day, NOW - 86_400_000], [HistoryRange.Week, NOW - 604_800_000], [HistoryRange.All, null]])("clears the history of the range %s since its start", async (range, since) => {
    await new DataClearing(context, "links").clearAsync([ClearingChoice.History], range);

    expect([requests(), notes()]).toEqual([[[BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since }]], []]);
  });

  it("names every choice that wasn't cleared, clears the others, and logs none of the data", async () => {
    context.answerRequest = (_method, parameters) => JSON.stringify(parameters).includes("History") ? Promise.resolve(null) : Promise.reject(new RangeError("https://example.com/"));

    expect(await new DataClearing(context, "links").clearAsync(EVERYTHING, HistoryRange.Hour)).toEqual([ClearingChoice.SiteData, ClearingChoice.SavedFiles, ClearingChoice.Answers]);
    expect(context.logs).toEqual(expect.arrayContaining(["Clearing the browsing data left SiteData: RangeError.", "Clearing the browsing data left Answers: RangeError."]));
    expect(notes().at(-1)).toEqual(["browser.siteData", "Not everything was deleted, so you may still be signed in to some sites. Try again. If that doesn't help, restart the app and try once more."]);
  });

  it.each([[[ClearingChoice.SavedFiles], ["SavedFiles"]], [[ClearingChoice.SiteData, ClearingChoice.SavedFiles], ["SiteData"]]])("clears the saved files of %j with the requests %j, and counts them as cleared", async (choices, parts) => {
    expect(await new DataClearing(context, "links").clearAsync(choices, HistoryRange.All)).toEqual([]);
    expect(requests()).toEqual(parts.map(t => [BrowserMethods.clearBrowsingData, { profileKey: "links", part: t, since: null }]));
  });

  it.each([[true, [ClearingChoice.SiteData]], [false, [ClearingChoice.SiteData, ClearingChoice.SavedFiles]]])("clears the saved files by themselves when what the sites saved isn't cleared, which works: %s", async (areFilesCleared, left) => {
    context.answerRequest = (_method, parameters) => areFilesCleared && JSON.stringify(parameters).includes("SavedFiles") ? Promise.resolve(null) : Promise.reject(new RangeError("The disk is full."));

    expect(await new DataClearing(context, "workspace-1").clearAsync([ClearingChoice.SiteData, ClearingChoice.SavedFiles], HistoryRange.All)).toEqual(left);
    expect(requests()).toEqual(["SiteData", "SavedFiles"].map(t => [BrowserMethods.clearBrowsingData, { profileKey: "workspace-1", part: t, since: null }]));
  });

  it.each(["workspace-1", "links"])("counts the saved files as cleared when the answer says that only what the sites saved is left, and asks for no second clearing, in %s", async profileKey => {
    context.answerRequest = () => Promise.resolve({ part: "SiteData" });

    expect(await new DataClearing(context, profileKey).clearAsync([ClearingChoice.SiteData, ClearingChoice.SavedFiles], HistoryRange.All)).toEqual([ClearingChoice.SiteData]);
    expect(requests()).toEqual([[BrowserMethods.clearBrowsingData, { profileKey, part: "SiteData", since: null }]]);
    expect(notes()).toEqual(profileKey === "links" ? [["browser.siteData", "Deleting…"], ["browser.siteData", expect.stringMatching(/^Not everything was deleted/u)]] : []);
  });

  it("has the runtime part say each choice that wasn't cleared, for a window of the choices that is gone", async () => {
    await new DataClearing(context, "links").sayNotClearedAsync([ClearingChoice.History, ClearingChoice.Answers]);

    expect(requests()).toEqual(["History", "Answers"].map(t => [BrowserMethods.sayNotCleared, { profileKey: "links", part: t, since: null }]));
  });

  it("offers no history for a workspace, and says nothing under the setting, which is about the person's own tabs", async () => {
    const clearing: DataClearing = new DataClearing(context, "workspace-1");
    await clearing.clearAsync(clearing.choices, HistoryRange.All);

    expect([clearing.isOwn, clearing.choices, notes()]).toEqual([false, [ClearingChoice.SiteData, ClearingChoice.SavedFiles, ClearingChoice.Answers], []]);
    expect(requests()).toEqual(["SiteData", "Answers"].map(t => [BrowserMethods.clearBrowsingData, { profileKey: "workspace-1", part: t, since: null }]));
  });

  it.each([["links", true, "sites", "Sites"], ["links", false, "the sites in your own tabs", "The sites in your own tabs"], ["workspace-1", false, "the sites opened in this workspace", "The sites opened in this workspace"]])("says whose data goes, for %s in an app that is a browser itself: %s", (profileKey, isBrowserApp, sites, start) => {
    context.answer("isBrowserApp", isBrowserApp);
    const clearing: DataClearing = new DataClearing(context, profileKey);

    expect(EVERYTHING.map(t => clearing.detailOf(t))).toEqual(["The pages you visited and the tabs you closed.", `Signs you out of ${sites} on this computer. Their saved pictures and files go too.`,
      `${start} may open a little slower the next time.`, `Your answers about the camera, the microphone and copied text are removed, so ${sites} ask again.`]);
  });
});
