/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import { NotificationHandle } from "@noldova/desktop.runtime";
import { beforeEach, describe, expect, it } from "vitest";

import { SiteDataDeletion } from "../../src/services/site-data-deletion.ts";
import { BrowserContext, writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("SiteDataDeletion", () => {
  const failure: Error = new Error("The profile wasn't cleared.");
  let surface: ScriptedViews;
  let context: BrowserContext;
  let deletion: SiteDataDeletion;
  let shown: NotificationPost[];

  beforeEach(() => {
    surface = new ScriptedViews([]);
    context = new BrowserContext(surface);
    deletion = new SiteDataDeletion(context);
    shown = [];
    context.answer("postNotification", post => {
      shown = [post];
      return new NotificationHandle("n-1", () => true, () => {
        shown = [];
      });
    });
  });

  function refuse(isRefused: boolean): void {
    surface.webViews.answer("clearProfileAsync", () => isRefused ? Promise.reject(failure) : Promise.resolve());
  }

  it("says in an error notification that not everything was deleted, and takes it back once a later deletion works", async () => {
    refuse(true);
    await expect(deletion.deleteAsync()).rejects.toBe(failure);
    const failed: readonly NotificationPost[] = shown;
    refuse(false);
    await deletion.deleteAsync();

    expect(failed).toEqual([new NotificationPost(QualifiedName.parse("browser.siteDataNotDeleted"), "last", "Not everything was deleted, so you may still be signed in to some sites.",
      "Try again. If that doesn't help, restart the app and try once more.", NotificationSeverity.Error, null, [], null)]);
    expect([shown, surface.webViews.callsOf("clearProfileAsync")]).toEqual([[], [["links"], ["links"]]]);
  });

  it("takes the notification back once the person's own tabs are cleared, not with another workspace, and posts none for a failure there", async () => {
    refuse(true);
    await expect(deletion.clearAsync("links")).rejects.toBe(failure);
    const none: readonly NotificationPost[] = shown;
    await expect(deletion.deleteAsync()).rejects.toBe(failure);
    refuse(false);
    await deletion.clearAsync("workspace-1");
    const afterOther: number = shown.length;
    await deletion.clearAsync("links");

    expect([none, afterOther, shown]).toEqual([[], 1, []]);
  });

  it("runs the deletions in the person's own tabs one after the other, so the last one asked for decides about the notification, and another workspace waits for none", async () => {
    const held: PromiseWithResolvers<void>[] = [];
    surface.webViews.answer("clearProfileAsync", key => {
      if (key !== "links")
        return Promise.resolve();
      const next = Promise.withResolvers<void>();
      held.push(next);
      return next.promise;
    });

    const refusedFirst = expect(deletion.deleteAsync()).rejects.toBe(failure);
    const cleared = deletion.clearAsync("links");
    await expect.poll(() => held.length).toBe(1);
    await deletion.clearAsync("workspace-1");
    const whileHeld: readonly unknown[] = [...surface.webViews.callsOf("clearProfileAsync")];
    held[0]?.reject(failure);
    await refusedFirst;
    const afterFailure: number = shown.length;
    await expect.poll(() => held.length).toBe(2);
    held[1]?.resolve();
    await cleared;
    const afterSuccess: number = shown.length;

    const deleted = deletion.clearAsync("links");
    const refusedLast = expect(deletion.deleteAsync()).rejects.toBe(failure);
    await expect.poll(() => held.length).toBe(3);
    held[2]?.resolve();
    await deleted;
    await expect.poll(() => held.length).toBe(4);
    held[3]?.reject(failure);
    await refusedLast;

    expect(whileHeld).toEqual([["links"], ["workspace-1"]]);
    expect([afterFailure, afterSuccess, shown.length]).toEqual([1, 0, 1]);
  });

  it("logs a notification that isn't posted, and still fails with why the data wasn't deleted", async () => {
    refuse(true);
    context.answer("postNotification", () => {
      throw new RangeError("Too many.");
    });

    await expect(deletion.deleteAsync()).rejects.toBe(failure);
    expect(writtenTo(context.log)).toEqual(["The notification that not everything was deleted wasn't posted: RangeError: Too many."]);
  });
});
