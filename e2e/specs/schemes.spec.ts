/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AppBrowser } from "../fixtures/app-browser.ts";
import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

interface IRefusedScheme {
  readonly name: string;
  readonly address: string;
}

interface INavigationStart {
  readonly name: string;
  script(address: string): string;
}

const ALLOWED_TITLE = "Allowed";
const ALLOWED_PAGE = `<!doctype html><title>${ALLOWED_TITLE}</title><p>Allowed fixture page</p>`;
const ADDRESS_FIELD = ".nol-browser-toolbar-field";
const PAGE_STATE_HEADING = ".nol-browser-page-state-heading";
const SRCDOC = "about:srcdoc";
const NOTICE_MESSAGE = ".nol-browser-request-notice-message";
const NOT_WEB_MESSAGE = AppBrowser.saying("opens only addresses that start with http: or https:.");
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

// The window's own URL is a file: URL, which the engine refuses before a page's navigation to it starts, so file: stands for it.
const WINDOW_URL_SCHEME: IRefusedScheme = { name: "file:", address: JSON.stringify("file:///") };
const REFUSED_SCHEMES: readonly IRefusedScheme[] = [
  { name: "data:", address: JSON.stringify("data:text/html,<title>Data page</title>") },
  { name: "blob:", address: "URL.createObjectURL(new Blob([\"<title>Blob page</title>\"], { type: \"text/html\" }))" },
  { name: "view-source:", address: "`view-source:${location.href}`" },
  { name: "devtools:", address: JSON.stringify("devtools://devtools/bundled/inspector.html") },
  { name: "chrome:", address: JSON.stringify("chrome://version/") },
  { name: "the app's desktop-file: protocol", address: JSON.stringify("desktop-file://grant/") }
];

const STARTS: readonly INavigationStart[] = [
  { name: "a link", script: address => `{ const link = document.createElement("a"); link.href = ${address}; document.body.append(link); link.click(); }` },
  { name: "the page's script", script: address => `location.href = ${address};` }
];

async function expectPageAsync(app: TestApp, url: string, title: string, message: string): Promise<void> {
  await expect.poll(() => app.viewPages.listAsync(), { message }).toEqual([new ViewPage(url, title)]);
}

function testRefusedScheme(scheme: IRefusedScheme): void {
  test(`refuses a navigation to ${scheme.name}`, async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": ALLOWED_PAGE, "/again": ALLOWED_PAGE });
    await app.allowLocalSitesAsync([allowed.origin]);
    await app.openPageAsync(allowed.url("/"));
    await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");

    for (const [index, start] of STARTS.entries()) {
      const last = index === 0 ? allowed.url("/") : allowed.url("/again");
      const barrier = `After ${start.name}`;
      await app.viewPages.takeCommitsAsync();

      await app.viewPages.runAsync(start.script(scheme.address));
      await app.viewPages.runAsync(`document.title = ${JSON.stringify(barrier)};`);

      await expectPageAsync(app, last, barrier, `The view didn't stay at ${last}, done loading, after ${scheme.name} from ${start.name}.`);
      expect(await app.viewPages.takeCommitsAsync(), `The view committed a navigation for ${scheme.name} from ${start.name}.`).toEqual([]);

      await app.viewPages.moveAsync(`location.href = ${JSON.stringify(allowed.url("/again"))};`);
      await expectPageAsync(app, allowed.url("/again"), ALLOWED_TITLE, "The view never loaded the allowed page again.");
    }
  });
}

test.describe("schemes", () => {
  test.describe("The app's window URL", () => testRefusedScheme(WINDOW_URL_SCHEME));

  test.describe("Other schemes", () => {
    for (const scheme of REFUSED_SCHEMES)
      testRefusedScheme(scheme);
  });

  test("`about:srcdoc` at the top", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": ALLOWED_PAGE, "/again": ALLOWED_PAGE });
    await app.allowLocalSitesAsync([allowed.origin]);
    await app.openPageAsync(allowed.url("/"));
    await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");
    const field = app.window.locator(ADDRESS_FIELD);

    for (const start of STARTS) {
      const requests = allowed.pagePaths.length;

      await app.viewPages.moveAsync(start.script(JSON.stringify(SRCDOC)));

      await expect(app.window.locator(PAGE_STATE_HEADING), `The pane never showed ${SRCDOC} from ${start.name} as refused.`).toHaveText(AppBrowser.saying(`doesn't open ${SRCDOC}`));
      await expect.poll(async () => (await app.viewPages.listAsync()).map(t => [t.url, t.isLoading]), { message: `The view didn't end ${SRCDOC} from ${start.name}.` })
        .toEqual([[SRCDOC, false]]);
      expect(allowed.pagePaths.length, `The allowed server received a request for ${SRCDOC} from ${start.name}.`).toBe(requests);
      const logged = (await app.viewPages.readLogAsync()).length;
      await app.window.getByRole("button", { name: "Reload", exact: true }).click();
      await expect(app.window.locator(PAGE_STATE_HEADING), `The pane didn't name ${SRCDOC} after Reload, from ${start.name}.`).toHaveText(AppBrowser.saying(`doesn't open ${SRCDOC}`));

      // A refused reload changes nothing a test can wait for, so the next navigation is the barrier: the pane's calls reach the view in
      // order, so a navigation the reload started, however late its request, starts before this one and stays in the view's log.
      await field.fill(allowed.url("/again"));
      await EntryKey.pressAsync(app.window);
      await expectPageAsync(app, allowed.url("/again"), ALLOWED_TITLE, `The allowed page didn't load again after ${SRCDOC} from ${start.name}.`);
      const started = (await app.viewPages.readLogAsync()).slice(logged).map(t => / starts (\S+)$/.exec(t)?.[1]).filter(t => !Object.isUndefined(t));
      expect(started, `${SRCDOC}'s reload from ${start.name} started a navigation.`).toEqual([allowed.url("/again")]);
      expect(allowed.pagePaths.slice(requests), `The allowed server received a request for ${SRCDOC}'s reload from ${start.name}.`).toEqual(["/again"]);
      await expect(app.window.locator(PAGE_STATE_HEADING), `The pane kept the refusal after the allowed page loaded again, after ${SRCDOC} from ${start.name}.`).toHaveCount(0);
    }
  });

  test("lets a subresource use data: and blob:", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": `<!doctype html><title>${ALLOWED_TITLE}</title><img id="data" src="${PIXEL}" alt="">` });
    await app.allowLocalSitesAsync([allowed.origin]);
    await app.openPageAsync(allowed.url("/"));
    await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");

    const widths = await app.viewPages.runAsync(`(async () => {
      const image = document.getElementById("data");
      await image.decode();
      const copy = new Image();
      copy.src = URL.createObjectURL(await (await fetch(image.src)).blob());
      await copy.decode();
      return [image.naturalWidth, copy.naturalWidth].join(" ");
    })()`);

    expect(widths, "The data: image and its blob: copy didn't both load.").toBe("1 1");
  });

  test("A page's own `javascript:` URL", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": ALLOWED_PAGE });
    await app.allowLocalSitesAsync([allowed.origin]);
    await app.openPageAsync(allowed.url("/"));
    await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");

    for (const start of STARTS) {
      const ran = `Ran from ${start.name}`;
      await app.viewPages.takeCommitsAsync();

      await app.viewPages.runAsync(start.script(JSON.stringify(`javascript:void (document.title = ${JSON.stringify(ran)})`)));

      await expectPageAsync(app, allowed.url("/"), ran, `The javascript: URL from ${start.name} didn't run in the allowed page's own document.`);
      expect(await app.viewPages.runAsync("location.origin"), `The page's origin changed after the javascript: URL from ${start.name}.`).toBe(allowed.origin);
      expect(await app.viewPages.takeCommitsAsync(), `The view committed a navigation for the javascript: URL from ${start.name}.`).toEqual([]);
    }
  });

  test("A typed `javascript:` address", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": ALLOWED_PAGE });
    await app.allowLocalSitesAsync([allowed.origin]);
    await app.openPageAsync(allowed.url("/"));
    await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");
    await app.viewPages.takeCommitsAsync();

    const field = app.window.locator(ADDRESS_FIELD);
    await field.fill("javascript:document.title='Typed'");
    await EntryKey.pressAsync(app.window);

    await expect(app.window.locator(NOTICE_MESSAGE), "The pane never refused the typed javascript: address.").toHaveText(NOT_WEB_MESSAGE);
    expect(await app.viewPages.runAsync("document.title"), "The typed javascript: address ran in the page.").toBe(ALLOWED_TITLE);
    const barrier = "After the typed address";
    await app.viewPages.runAsync(`document.title = ${JSON.stringify(barrier)};`);
    await expectPageAsync(app, allowed.url("/"), barrier, "The view left the allowed page after the typed javascript: address.");
    expect(await app.viewPages.takeCommitsAsync(), "The view committed a navigation for the typed javascript: address.").toEqual([]);
  });
});
