/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const VIEW = ".nol-browser-page-view";
const REOPEN_KEY = "ControlOrMeta+Shift+KeyT";
const ADDRESS_KEY = "ControlOrMeta+KeyL";
const PAINTED = "performance.getEntriesByName(\"first-contentful-paint\").length > 0";
const IN_PAGE = "the page";
const IN_FIELD = "the address field";
const CLOSE_KEY = process.platform === "darwin" ? "meta" : "control";

function pageOf(title: string): string {
  return `<!doctype html><title>${title}</title><body style="margin:0"><a href="/linked" style="display:block;width:200px;height:60px">Link</a><p>${title}</p>`;
}

// A tab an agent uses says so after its title.
function tabOf(app: TestApp, title: string): Locator {
  return app.window.getByRole("tab", { name: new RegExp(`^${title}(?:,|$)`, "u") });
}

function fieldOf(app: TestApp): Locator {
  return app.window.locator(ADDRESS_FIELD).filter({ visible: true });
}

// Where the keyboard goes: the page, the address field, or another element by its tag.
function keyboardAsync(app: TestApp): Promise<string> {
  return app.window.evaluate(([page, field]) => {
    const active = document.activeElement;
    return active?.tagName === "WEBVIEW" ? page : active?.classList.contains("nol-browser-toolbar-field") === true ? field : active?.tagName ?? "nothing";
  }, [IN_PAGE, IN_FIELD] as const);
}

async function expectKeyboardAsync(app: TestApp, title: string, place: string, how: string): Promise<void> {
  await expect(tabOf(app, title), `${title} isn't in front ${how}.`).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => keyboardAsync(app), { message: `${title}: the keyboard isn't in ${place} ${how}.` }).toBe(place);
}

async function openAsync(app: TestApp, url: string, title: string): Promise<void> {
  await expect(fieldOf(app)).toBeFocused();
  await app.window.keyboard.type(url);
  await EntryKey.pressAsync(app.window);
  await expectKeyboardAsync(app, title, IN_PAGE, "after its address was entered");
  // The engine keeps keys and clicks from a page until its first contentful paint, which can come after its title and the focus.
  await expect.poll(() => app.viewPages.runAtAsync(url, PAINTED), { message: `${title} never painted.` }).toBe("true");
}

async function openNewAsync(app: TestApp): Promise<void> {
  await app.window.getByRole("button", { name: "New tab", exact: true }).click();
  await expect(fieldOf(app)).toHaveValue("");
}

// Opens Garden and then Roses, which is in front.
async function openTwoAsync(app: TestApp, servers: FixtureServers): Promise<FixtureServer> {
  const server = await servers.startAsync("garden.open.test", { "/": pageOf("Garden"), "/roses": pageOf("Roses"), "/linked": pageOf("Linked") });
  await openAsync(app, server.url("/"), "Garden");
  await openNewAsync(app);
  await openAsync(app, server.url("/roses"), "Roses");
  return server;
}

async function pressLinkBehindAsync(app: TestApp): Promise<void> {
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 50, box.y + 20, { button: "middle" });
}

browserAppTest.describe("where the keyboard goes when the tab in front changes", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest("the page has it after a click on its tab, the keys that switch tabs and the close of the tab beside it, however its address came", async ({ app, servers }) => {
    const server = await openTwoAsync(app, servers);

    await tabOf(app, "Garden").click();
    await expectKeyboardAsync(app, "Garden", IN_PAGE, "after a click on its tab");
    await app.viewPages.pressAtAsync(server.url("/"), "Tab", ["control"]);
    await expectKeyboardAsync(app, "Roses", IN_PAGE, "after Ctrl+Tab");
    await app.viewPages.pressAtAsync(server.url("/roses"), "Tab", ["control", "shift"]);
    await expectKeyboardAsync(app, "Garden", IN_PAGE, "after Ctrl+Shift+Tab");
    await tabOf(app, "Garden").click({ button: "middle" });
    await expectKeyboardAsync(app, "Roses", IN_PAGE, "after the tab beside it closed");
    await openNewAsync(app);
    await openAsync(app, server.url("/"), "Garden");
    await app.viewPages.pressAtAsync(server.url("/"), "W", [CLOSE_KEY]);
    await expectKeyboardAsync(app, "Roses", IN_PAGE, "after a key closed the tab beside it");
  });

  browserAppTest("the address field has it only in a tab the person left there and in an empty new one", async ({ app, servers }) => {
    await openTwoAsync(app, servers);

    await fieldOf(app).click();
    await tabOf(app, "Garden").click();
    await expectKeyboardAsync(app, "Garden", IN_PAGE, "after a click on its tab");
    await tabOf(app, "Roses").click();
    await expectKeyboardAsync(app, "Roses", IN_FIELD, "though the person left the tab there");
    await openNewAsync(app);
    await tabOf(app, "Garden").click();
    await expectKeyboardAsync(app, "Garden", IN_PAGE, "after a click on its tab");
    await tabOf(app, "New tab").click();
    await expectKeyboardAsync(app, "New tab", IN_FIELD, "though it is empty");
  });

  browserAppTest("the page has it in a tab nobody was in yet: one opened behind and one from last time", async ({ app, servers }) => {
    const server = await openTwoAsync(app, servers);

    await pressLinkBehindAsync(app);
    const unseen = app.window.getByRole("tab", { name: `${server.url("/linked")}, Opened from Roses`, exact: true });
    await expect(unseen).toHaveAttribute("aria-selected", "false");
    await unseen.click();
    await expectKeyboardAsync(app, "Linked", IN_PAGE, "after the first click on its tab");

    await app.restartAsync();
    await tabOf(app, "Garden").click();
    await expectKeyboardAsync(app, "Garden", IN_PAGE, "after a click on its tab from last time");
  });

  browserAppTest("the address key gives it to the address field after a click in the empty area of a new tab, and what the person types opens", async ({ app, servers }) => {
    const server = await openTwoAsync(app, servers);
    await openNewAsync(app);
    const view = app.window.locator(VIEW).filter({ visible: true });
    const box = await view.boundingBox();

    await view.click({ position: { x: 4, y: (box?.height ?? 0) - 4 } });
    await expect(fieldOf(app), "The click left the keyboard in the address field.").not.toBeFocused();
    await app.window.keyboard.press(ADDRESS_KEY);
    await expect(fieldOf(app), "The address key didn't reach the page's part.").toBeFocused();
    await app.window.keyboard.type(server.url("/linked"));
    await EntryKey.pressAsync(app.window);
    await expectKeyboardAsync(app, "Linked", IN_PAGE, "after its address was entered");
  });

  browserAppTest("the address field has it once the person goes there right after they reopen a tab, and what they type opens", async ({ app, servers }) => {
    const server = await openTwoAsync(app, servers);

    await tabOf(app, "Roses").click({ button: "middle" });
    await expect(app.window.getByRole("tab")).toHaveCount(1);
    await app.viewPages.holdPageEventsAsync(null);
    await fieldOf(app).press(REOPEN_KEY);
    await expect.poll(() => app.viewPages.heldCountAsync(), { message: "The reopened tab's view was never attached." }).toBe(1);
    await expect(fieldOf(app)).toHaveValue(server.url("/roses"));
    await fieldOf(app).click();
    await expect(fieldOf(app), "The person's click didn't give the address field the keyboard.").toBeFocused();

    await app.viewPages.releasePageEventsAsync();
    // The page takes the focus as its load starts, so by its first paint it would have it.
    await expect.poll(() => app.viewPages.runAtAsync(server.url("/roses"), PAINTED).catch(() => "no view there yet"), { message: "The reopened page never painted." }).toBe("true");
    await expectKeyboardAsync(app, "Roses", IN_FIELD, "after its page arrived");
    await app.window.keyboard.type(server.url("/linked"));
    await EntryKey.pressAsync(app.window);
    await expectKeyboardAsync(app, "Linked", IN_PAGE, "after its address was entered");
  });
});
