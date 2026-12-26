/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import { Confirmation } from "@noldova/desktop.window";
import { describe, expect, it, vi } from "vitest";

import { SiteDataDeletion } from "../../../src/app/services/site-data-deletion.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("SiteDataDeletion", () => {
  function notesOf(context: WindowContext): readonly (readonly unknown[])[] {
    return context.callsOf("setSettingNote").map(([setting, note]) => [setting, note]);
  }

  function requestsOf(context: WindowContext): readonly (readonly unknown[])[] {
    return context.requests.map(t => [t.method, t.parameters]);
  }

  it("asks first, and deletes and says nothing when the person cancels", async () => {
    const context: WindowContext = new WindowContext();
    context.answer("confirmAsync", () => Promise.resolve(false));

    await new SiteDataDeletion(context).askAsync();

    expect(context.callsOf("confirmAsync")).toEqual([[new Confirmation("Delete what sites saved?",
      "This signs you out of the sites in your own tabs: their cookies, sign-ins and other saved data are deleted. Your history, bookmarks and open tabs stay.", "Delete", true)]]);
    expect([requestsOf(context), notesOf(context)]).toEqual([[], []]);
  });

  it("says that it deletes until the data is deleted, and only then when it was, and asks nothing more meanwhile", async () => {
    const context: WindowContext = new WindowContext();
    context.answer("confirmAsync", () => Promise.resolve(true));
    const answered: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = () => answered.promise;
    const deletion: SiteDataDeletion = new SiteDataDeletion(context);

    const deleting: Promise<void> = deletion.askAsync();
    await vi.waitFor(() => expect(notesOf(context)).toEqual([["browser.siteData", "Deleting…"]]));
    await deletion.askAsync();
    const whileDeleting: readonly number[] = [context.callsOf("confirmAsync").length, notesOf(context).length];
    answered.resolve(null);
    await deleting;

    expect([whileDeleting, requestsOf(context)]).toEqual([[1, 1], [[BrowserMethods.clearSiteData, null]]]);
    expect(notesOf(context)).toEqual([["browser.siteData", "Deleting…"], ["browser.siteData", expect.stringMatching(/^Deleted .*\d.*\. An open page may look signed in until you reload it\.$/u)]]);
  });

  it("says what to do when not everything was deleted, under the setting and in an error notification, never that it was, and takes the notification back once the person tries again and it is", async () => {
    const context: WindowContext = new WindowContext();
    context.answer("confirmAsync", () => Promise.resolve(true));
    context.answerRequest = () => Promise.reject(new RangeError("The profile wasn't cleared."));
    const deletion: SiteDataDeletion = new SiteDataDeletion(context);

    await deletion.askAsync();
    const failed: readonly (readonly unknown[])[] = notesOf(context);
    const posted: readonly NotificationPost[] = [...context.notifications];
    context.answerRequest = () => Promise.resolve(null);
    await deletion.askAsync();

    expect(failed).toEqual([["browser.siteData", "Deleting…"],
      ["browser.siteData", "Not everything was deleted, so you may still be signed in to some sites. Try again. If that doesn't help, restart the app and try once more."]]);
    expect(context.logs).toEqual(["What the sites saved wasn't all deleted: RangeError."]);
    expect(posted).toEqual([new NotificationPost(QualifiedName.parse("browser.siteDataNotDeleted"), "last", "Not everything was deleted, so you may still be signed in to some sites.",
      "Try again. If that doesn't help, restart the app and try once more.", NotificationSeverity.Error, null, [], null)]);
    expect(notesOf(context).at(-1)).toEqual(["browser.siteData", expect.stringMatching(/^Deleted /u)]);
    expect(context.notifications).toEqual([]);
  });

  it("logs a failure's notification that isn't posted, and the person can try again", async () => {
    const context: WindowContext = new WindowContext();
    context.answer("confirmAsync", () => Promise.resolve(true));
    context.answer("postNotificationAsync", () => Promise.reject(new RangeError("The runtime is away.")));
    context.answerRequest = () => Promise.reject(new RangeError("The runtime is away."));
    const deletion: SiteDataDeletion = new SiteDataDeletion(context);

    await deletion.askAsync();
    await deletion.askAsync();

    expect(context.logs.slice(0, 2)).toEqual(["What the sites saved wasn't all deleted: RangeError.", "The notification that not everything was deleted wasn't posted: RangeError."]);
    expect([context.logs.length, requestsOf(context).length]).toEqual([4, 2]);
  });
});
