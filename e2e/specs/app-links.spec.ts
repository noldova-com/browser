/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { AppLinkSite } from "../fixtures/app-link-site.ts";
import { PersonAnswer } from "../fixtures/person-answer.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const ROOM = "example-meetings://room/42";

test.describe("a link that opens another app", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, () => {
  test("asks above the page each time, and opens the app only with Open", async ({ app, servers }) => {
    const site = await AppLinkSite.openAsync(app, servers);

    await site.pressAsync(AppLinkSite.JOIN);
    await expect(site.question).toHaveAccessibleName(/^meet\.localhost(:\d+)? wants to open the app Example Meetings\.$/u);
    await PersonAnswer.pressAsync(app, site.question, "Cancel");
    await site.retryAsync();
    await site.expectPageAsync();
    expect(await site.openedAsync()).toEqual([]);

    await site.pressAsync(AppLinkSite.JOIN);
    await PersonAnswer.pressAsync(app, site.question, "Open");
    await expect.poll(() => site.openedAsync(), { message: "The app never opened." }).toEqual([ROOM]);

    await site.pressAsync(AppLinkSite.JOIN);
    await expect(site.question, "The next press didn't ask again.").toBeVisible();
    await site.expectPageAsync();
    expect(await site.openedAsync()).toEqual([ROOM]);
  });

  test("opens the person's mail app at once", async ({ app, servers }) => {
    const site = await AppLinkSite.openAsync(app, servers);

    await site.pressAsync(AppLinkSite.MAIL);
    await expect.poll(() => site.openedAsync(), { message: "The mail app never opened." }).toEqual(["mailto:ada@example.com"]);
    await expect(site.question).toHaveCount(0);
    await site.expectPageAsync();
  });

  test("says above the page that an app it asked about didn't start", async ({ app, servers }) => {
    const site = await AppLinkSite.openAsync(app, servers);

    await site.pressAsync(AppLinkSite.BROKEN);
    await expect(site.question).toHaveAccessibleName(/Example Broken/u);
    await expect(site.notice).toHaveCount(0);
    await PersonAnswer.pressAsync(app, site.question, "Open");
    await expect(site.notice).toBeVisible();
    await expect(site.question).toHaveCount(0);
    await site.expectPageAsync();
    expect(await site.openedAsync()).toEqual([]);
  });

  test("says above the page that no app opens it, until another link asks", async ({ app, servers }) => {
    const site = await AppLinkSite.openAsync(app, servers);

    await site.pressAsync(AppLinkSite.NOTHING);
    await expect(site.notice).toBeVisible();
    await site.expectPageAsync();
    await site.pressAsync(AppLinkSite.JOIN);
    await expect(site.question).toBeVisible();
    await expect(site.notice).toHaveCount(0);
    expect(await site.openedAsync()).toEqual([]);
  });
});
