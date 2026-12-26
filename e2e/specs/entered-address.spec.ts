/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const TOOLBAR = "nol-browser-toolbar";
const WORDS = ".nol-browser-toolbar-words";
const SLOW = "/slow";
const SLOW_ANSWER_MILLISECONDS = 2000;

function pageOf(title: string): string {
  return `<!doctype html><title>${title}</title><p>${title}</p>`;
}

function startAsync(servers: FixtureServers, name: string): Promise<FixtureServer> {
  return servers.startAsync(name, { "/": pageOf("Docs"), [SLOW]: pageOf("Slow") });
}

async function openAsync(app: TestApp, docs: FixtureServer): Promise<void> {
  await app.allowLocalSitesAsync([docs.origin]);
  await app.openPageAsync(docs.url("/"));
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the docs page." }).toEqual([new ViewPage(docs.url("/"), "Docs")]);
  await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true })).toHaveValue(docs.url("/"));
}

async function typeAsync(app: TestApp, url: string): Promise<void> {
  await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).click();
  await app.window.keyboard.type(url);
  await expect(app.window.locator(TOOLBAR).filter({ visible: true }).locator(WORDS), "The typed text still stands beside the words on the page before it.").toHaveCount(0);
}

// Reads the shown address field and the words on its page's security in every painted frame from now on, and gives each reading that differs from the one before.
async function recordAsync(app: TestApp): Promise<() => Promise<readonly string[]>> {
  const readings = await app.window.evaluateHandle(([field, toolbar, words]) => {
    const seen: string[] = [];
    const read = (): void => {
      const shown = [...document.querySelectorAll<HTMLInputElement>(field)].find(t => t.checkVisibility({ visibilityProperty: true }));
      const reading = shown === undefined ? "no field" : [shown.value, shown.closest(toolbar)?.querySelector(words)?.textContent ?? ""].join(" ").trim();
      if (seen.at(-1) !== reading)
        seen.push(reading);
      requestAnimationFrame(read);
    };
    read();
    return seen;
  }, [ADDRESS_FIELD, TOOLBAR, WORDS] as const);
  return () => readings.jsonValue();
}

async function enterSlowAsync(app: TestApp, docs: FixtureServer): Promise<void> {
  const before = docs.pagePaths.filter(t => t === SLOW).length;
  await EntryKey.pressAsync(app.window);
  await expect.poll(() => docs.pagePaths.filter(t => t === SLOW).length, { message: "The site was never asked for the page." }).toBe(before + 1);
  await expect(app.window.getByRole("button", { name: "Stop", exact: true }).filter({ visible: true }), "The page never said that it loads.").toBeVisible();
}

test.describe("the address the person entered", () => {
  for (const isNew of [false, true])
    test(`stays in the field ${isNew ? "of a new tab" : "over another page"} until its page arrives, and says nothing on security before`, async ({ app, servers }) => {
      const docs = await startAsync(servers, "docs.localhost");
      await openAsync(app, docs);
      if (isNew) {
        await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).press("ControlOrMeta+KeyT");
        await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true }), "The new tab doesn't show.").toHaveValue("");
      }
      const release = docs.hold(SLOW);
      const url = docs.url(SLOW);
      await typeAsync(app, url);
      const readAsync = await recordAsync(app);

      const entered = Date.now();
      await enterSlowAsync(app, docs);
      await expect.poll(() => Date.now() - entered, { message: "The answer wasn't held long enough.", timeout: 10_000 }).toBeGreaterThanOrEqual(SLOW_ANSWER_MILLISECONDS);
      release();

      await expect(app.window.locator(TOOLBAR).filter({ visible: true }).locator(WORDS), "The page's security isn't said.").toHaveText("Not secure");
      await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title)).toContain("Slow");
      await expect(app.window.getByRole("button", { name: "Reload", exact: true }).filter({ visible: true })).toBeVisible();
      await expect.poll(readAsync, { message: "The field showed something else between Enter and the page." }).toEqual([url, `${url} Not secure`]);
    });

  test("stays while its site leads on to another one, which hasn't answered yet", async ({ app, servers }) => {
    const docs = await startAsync(servers, "docs.localhost");
    await openAsync(app, docs);
    const [first, second] = [await startAsync(servers, "first.open.test"), await startAsync(servers, "second.open.test")];
    first.redirect("/go", second.url(SLOW));
    const release = second.hold(SLOW);
    await typeAsync(app, first.url("/go"));
    const readAsync = await recordAsync(app);

    await enterSlowAsync(app, second);
    expect(await readAsync(), "The field didn't keep the entered address.").toEqual([first.url("/go")]);
    release();

    await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true }), "The field doesn't show where the address led.").toHaveValue(second.url(SLOW));
    await expect(app.window.getByRole("button", { name: "Reload", exact: true }).filter({ visible: true })).toBeVisible();
    await expect.poll(readAsync, { message: "The field showed something else on the way." }).toEqual([first.url("/go"), `${second.url(SLOW)} Not secure`]);
  });

  test("stays while an address can't open, goes back to the page's own once the load is stopped, and never takes the place of what the person types", async ({ app, servers }) => {
    const docs = await startAsync(servers, "docs.localhost");
    const gone = await startAsync(servers, "gone.localhost");
    await openAsync(app, docs);
    await app.allowLocalSitesAsync([docs.origin, gone.origin]);
    await gone.closeAsync();
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });

    const release = docs.hold(SLOW);
    await typeAsync(app, docs.url(SLOW));
    await enterSlowAsync(app, docs);
    await expect(field, "The field doesn't keep the address that loads.").toHaveValue(docs.url(SLOW));
    await app.window.getByRole("button", { name: "Stop", exact: true }).filter({ visible: true }).click();
    await expect(field, "The field doesn't go back to the page's address.").toHaveValue(docs.url("/"));

    await typeAsync(app, docs.url(SLOW));
    await enterSlowAsync(app, docs);
    await typeAsync(app, "words of the person");
    release();
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The page never arrived." }).toEqual(["Slow"]);
    await expect(app.window.getByRole("button", { name: "Reload", exact: true }).filter({ visible: true })).toBeVisible();
    await expect(field, "The page's address took the place of what the person typed.").toHaveValue("words of the person");

    await field.selectText();
    await app.window.keyboard.type(gone.url("/"));
    const readAsync = await recordAsync(app);
    await EntryKey.pressAsync(app.window);
    await expect(app.window.locator("h2.nol-browser-page-state-heading")).toHaveText(`Can't reach ${new URL(gone.origin).host}`);
    expect((await readAsync()).filter(t => !t.startsWith(gone.url("/"))), "The field showed another address before the load failed.").toEqual([]);
  });
});
