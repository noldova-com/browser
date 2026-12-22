/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const PAGE_TITLE = "Docs";
const PAGE_TABS = "nol-tab-group [role=tab]";

test.describe("close page", () => {
  test("an app closes a page it opened through the module's command, and opens it again under the same instance", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": `<!doctype html><title>${PAGE_TITLE}</title><p>Docs fixture page</p>` });
    await app.allowLocalSitesAsync([docs.origin]);
    const shown = [new ViewPage(docs.url("/"), PAGE_TITLE)];
    const tabs = app.window.locator(PAGE_TABS).filter({ hasText: PAGE_TITLE });
    const kept = await app.openPageAsync(docs.url("/"), "other");
    await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the page that stays." }).toEqual(shown);
    const page = await app.openPageAsync(docs.url("/"));
    await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the page to close." }).toEqual([...shown, ...shown]);
    const target = { profileKey: TestApp.PROFILE_KEY, instance: page };

    await app.requestAsync("agent-double.closePage", { ...target, instance: kept });
    await app.requestAsync("agent-double.closePage", target);

    await expect.poll(() => app.viewPages.listAsync(), { message: "The closed page's view stayed, or the other workspace's page closed too." }).toEqual(shown);
    await expect(tabs).toHaveCount(1);
    await app.requestAsync("agent-double.closePage", target);
    await app.requestAsync("agent-double.openPage", { ...target, url: docs.url("/") });
    await expect.poll(() => app.viewPages.listAsync(), { message: "The closed page didn't open again." }).toEqual([...shown, ...shown]);
    await expect(tabs).toHaveCount(2);
  });
});
