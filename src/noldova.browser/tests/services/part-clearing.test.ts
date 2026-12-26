/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowsingDataPart } from "@noldova/browser.protocol";
import { FailureCode, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import { NotificationHandle } from "@noldova/desktop.runtime";
import { beforeEach, describe, expect, it } from "vitest";

import { PartClearing } from "../../src/services/part-clearing.ts";
import { BrowserContext, writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("PartClearing", () => {
  const failure: Error = new Error("The profile wasn't cleared.");
  const standing: AbortSignal = new AbortController().signal;
  const gone: AbortSignal = AbortSignal.abort(FailureCode.Cancelled);
  let context: BrowserContext;
  let clearing: PartClearing;
  let shown: NotificationPost[];

  beforeEach(() => {
    context = new BrowserContext(new ScriptedViews([]));
    clearing = new PartClearing(context, "links", BrowsingDataPart.SiteData);
    shown = [];
    context.answer("postNotification", post => {
      shown = [post];
      return new NotificationHandle("n-1", () => true, () => {
        shown = [];
      });
    });
  });

  function failAsync(signal: AbortSignal, on: PartClearing = clearing): Promise<void> {
    return expect(on.runAsync(signal, () => Promise.reject(failure))).rejects.toBe(failure);
  }

  it("says in an error notification what wasn't cleared once the window that asked is gone, and takes it back once a later try works", async () => {
    await failAsync(gone);
    const failed: readonly NotificationPost[] = shown;
    await clearing.runAsync(standing, () => Promise.resolve());

    expect(failed).toEqual([new NotificationPost(QualifiedName.parse("browser.siteDataNotDeleted"), "SiteData links", "Not everything was deleted, so you may still be signed in to some sites.",
      "Try again. If that doesn't help, restart the app and try once more.", NotificationSeverity.Error, null, [], null)]);
    expect(shown).toEqual([]);
  });

  it("posts nothing while the window that asked stands, also when its request took too long, or once the part is cleared", async () => {
    await failAsync(standing);
    await failAsync(AbortSignal.abort(FailureCode.DeadlineExceeded));
    await clearing.runAsync(gone, () => Promise.resolve());

    expect(shown).toEqual([]);
  });

  it.each([[BrowsingDataPart.History, "Not cleared: History."], [BrowsingDataPart.Answers, "Not cleared: Your answers to sites."]])("names the part %s", async (part, title) => {
    await failAsync(gone, new PartClearing(context, "links", part));

    expect(shown.map(t => [t.key, t.title])).toEqual([[`${part} links`, title]]);
  });

  it("says that the last try failed when a window asks, once that try has ended, and nothing when it worked", async () => {
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const refused = expect(clearing.runAsync(standing, () => held.promise)).rejects.toBe(failure);
    const said: Promise<void> = clearing.sayNotClearedAsync();
    const meanwhile: number = shown.length;
    held.reject(failure);
    await refused;
    await said;
    const afterFailure: number = shown.length;
    await clearing.runAsync(standing, () => Promise.resolve());
    await clearing.sayNotClearedAsync();

    expect([meanwhile, afterFailure, shown.length]).toEqual([0, 1, 0]);
  });

  it("runs the tries one after the other, so the last one asked for decides about the notification", async () => {
    const first: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const steps: string[] = [];
    const refused = expect(clearing.runAsync(gone, () => {
      steps.push("first starts");
      return first.promise;
    })).rejects.toBe(failure);
    const cleared: Promise<void> = clearing.runAsync(gone, () => {
      steps.push(`second starts with ${shown.length} shown`);
      return Promise.resolve();
    });
    await expect.poll(() => steps).toEqual(["first starts"]);
    first.reject(failure);
    await refused;
    await cleared;

    expect([steps, shown]).toEqual([["first starts", "second starts with 1 shown"], []]);
  });

  it("logs a notification that isn't posted, and still fails with why the part wasn't cleared", async () => {
    context.answer("postNotification", () => {
      throw new RangeError("Too many.");
    });

    await failAsync(gone);
    expect(writtenTo(context.log)).toEqual(["The notification that not everything was deleted wasn't posted: RangeError: Too many."]);
  });
});
