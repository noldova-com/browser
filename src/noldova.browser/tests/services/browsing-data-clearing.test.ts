/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowsingDataLeft, BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
import { FailureCode } from "@noldova/desktop.protocol";
import { NotificationHandle } from "@noldova/desktop.runtime";
import { beforeEach, describe, expect, it } from "vitest";

import { BrowsingDataClearing } from "../../src/services/browsing-data-clearing.ts";
import type { PartClearing } from "../../src/services/part-clearing.ts";
import { BrowserContext } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("BrowsingDataClearing", () => {
  const failure: Error = new Error("The profile wasn't cleared.");
  const gone: AbortSignal = AbortSignal.abort(FailureCode.Cancelled);
  let context: BrowserContext;
  let clearing: BrowsingDataClearing;
  let shown: Set<string | null>;

  beforeEach(() => {
    context = new BrowserContext(new ScriptedViews([]));
    clearing = new BrowsingDataClearing(context);
    shown = new Set<string | null>();
    context.answer("postNotification", post => {
      shown.add(post.key);
      return new NotificationHandle("n-1", () => true, () => void shown.delete(post.key));
    });
  });

  function failAsync(profileKey: string, part: BrowsingDataPart): Promise<void> {
    return expect(clearing.runAsync(new BrowsingDataRequest(profileKey, part), 1, gone, () => Promise.reject(failure), () => Promise.resolve())).rejects.toBe(failure);
  }

  it("keeps one clearing for each part of each profile, whatever the time", () => {
    const history: PartClearing = clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.History));
    const others: readonly PartClearing[] = [clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.SiteData)), clearing.of(new BrowsingDataRequest("workspace-1", BrowsingDataPart.SiteData))];

    expect(clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.History, 1))).toBe(history);
    expect(new Set([history, ...others]).size).toBe(3);
  });

  it("takes back that the saved files weren't cleared once what the sites of that profile saved is, and nothing of another profile or part", async () => {
    await failAsync("links", BrowsingDataPart.SavedFiles);
    await failAsync("links", BrowsingDataPart.Answers);
    await failAsync("workspace-1", BrowsingDataPart.SavedFiles);
    expect(await clearing.runAsync(new BrowsingDataRequest("links", BrowsingDataPart.SiteData), 1, gone, () => Promise.resolve(), () => Promise.resolve())).toBeNull();
    await clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.SavedFiles)).sayNotClearedAsync();

    expect([...shown]).toEqual(["Answers links", "SavedFiles workspace-1"]);
  });

  it("keeps that the saved files weren't cleared when what the sites saved wasn't either", async () => {
    await failAsync("links", BrowsingDataPart.SavedFiles);
    await failAsync("links", BrowsingDataPart.SiteData);
    await clearing.of(new BrowsingDataRequest("links", BrowsingDataPart.SavedFiles)).sayNotClearedAsync();

    expect([...shown]).toEqual(["SavedFiles links", "SiteData links"]);
  });

  it("takes back that the saved files weren't cleared when only what goes after what the sites saved failed, and says and answers that failure", async () => {
    await failAsync("workspace-1", BrowsingDataPart.SavedFiles);
    const left: BrowsingDataLeft | null = await clearing.runAsync(new BrowsingDataRequest("workspace-1", BrowsingDataPart.SiteData), 1, gone, () => Promise.resolve(), () => Promise.reject(failure));
    await clearing.of(new BrowsingDataRequest("workspace-1", BrowsingDataPart.SavedFiles)).sayNotClearedAsync();
    const afterCleanup: readonly (string | null)[] = [...shown];
    await failAsync("workspace-1", BrowsingDataPart.SavedFiles);

    expect(left).toEqual(new BrowsingDataLeft(BrowsingDataPart.SiteData));
    expect([afterCleanup, [...shown]]).toEqual([["SiteData workspace-1"], ["SiteData workspace-1", "SavedFiles workspace-1"]]);
  });

  it("keeps a later failure to clear the saved files, also one asked for while what the sites saved is still being cleared", async () => {
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const cleared: Promise<BrowsingDataLeft | null> = clearing.runAsync(new BrowsingDataRequest("links", BrowsingDataPart.SiteData), 1, gone, () => held.promise, () => Promise.resolve());
    const failed: Promise<void> = failAsync("links", BrowsingDataPart.SavedFiles);
    held.resolve();
    await cleared;
    await failed;

    expect([...shown]).toEqual(["SavedFiles links"]);
  });

  it.each([
    { how: "fails", isGone: true, window: 1, left: ["Answers links", "SiteData workspace-1"] }, { how: "works", isGone: true, window: 1, left: ["SiteData workspace-1"] },
    { how: "works", isGone: false, window: 1, left: [] }, { how: "works", isGone: true, window: 2, left: [] }
  ])("says once what failed for window 1 while it was open, when a later clearing for window $window $how, the window closed meanwhile: $isGone", async ({ how, isGone, window, left }) => {
    const open: AbortController = new AbortController();
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const partly: Promise<BrowsingDataLeft | null> = clearing.runAsync(new BrowsingDataRequest("workspace-1", BrowsingDataPart.SiteData), 1, open.signal, () => Promise.resolve(), () => Promise.reject(failure));
    const later: Promise<unknown> = clearing.runAsync(new BrowsingDataRequest("links", BrowsingDataPart.Answers), window, open.signal, () => held.promise, () => Promise.resolve()).catch((error: unknown) => error);
    await partly;
    const early: number = shown.size;
    if (isGone)
      open.abort(FailureCode.Cancelled);
    if (how === "fails")
      held.reject(failure);
    else
      held.resolve();
    await later;

    expect([early, [...shown]]).toEqual([0, left]);
  });

  it("says that the saved files weren't cleared, too, when what the sites saved fails later and the window closed meanwhile", async () => {
    const open: AbortController = new AbortController();
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    await expect(clearing.runAsync(new BrowsingDataRequest("links", BrowsingDataPart.SavedFiles), 1, open.signal, () => Promise.reject(failure), () => Promise.resolve())).rejects.toBe(failure);
    const later = expect(clearing.runAsync(new BrowsingDataRequest("links", BrowsingDataPart.SiteData), 1, open.signal, () => held.promise, () => Promise.resolve())).rejects.toBe(failure);
    open.abort(FailureCode.Cancelled);
    held.reject(failure);
    await later;

    expect([...shown]).toEqual(["SiteData links", "SavedFiles links"]);
  });

  it("says nothing more of what a later clearing for another window took back before the window closed", async () => {
    const open: AbortController = new AbortController();
    const standing: AbortSignal = new AbortController().signal;
    const files: BrowsingDataRequest = new BrowsingDataRequest("links", BrowsingDataPart.SavedFiles);
    await expect(clearing.runAsync(files, 1, open.signal, () => Promise.reject(failure), () => Promise.resolve())).rejects.toBe(failure);
    await clearing.runAsync(files, 2, standing, () => Promise.resolve(), () => Promise.resolve());
    open.abort(FailureCode.Cancelled);
    await clearing.runAsync(new BrowsingDataRequest("links", BrowsingDataPart.Answers), 1, open.signal, () => Promise.resolve(), () => Promise.resolve());

    expect([...shown]).toEqual([]);
  });
});
