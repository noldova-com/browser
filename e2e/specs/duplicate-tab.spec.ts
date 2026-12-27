/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const FIRST = "first";
const PRESS_LINE = /button "Press" \[(e\d+)\]/u;
const SCROLLED = 900;
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;
const TYPED = "Roses for the front bed";
// What a page holds of the person's: whether it is the first tab's, what they typed in its fields and how far it is scrolled.
const HELD = "[window.kept ?? \"copy\", ...[...document.querySelectorAll(\"input\")].map(t => t.value), Math.round(scrollY)].join(\" | \")";

function pageOf(title: string, content: string = ""): string {
  return `<!doctype html><title>${title}</title><h1>${title}</h1><button type="button">Press</button>${content}`;
}

function tabsOf(app: TestApp, title: string): Locator {
  return app.window.getByRole("tab", { name: title });
}

async function loadedAsync(app: TestApp, titles: readonly string[]): Promise<void> {
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.title).sort(), { message: `The tabs never showed ${titles.join(", ")}.` })
    .toEqual([...titles].sort());
}

// Opens the address in the person's own browsing. The tab is shared, which changes nothing until the agent acts.
async function openAsync(app: TestApp, url: string): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: "Scout" });
}

async function duplicateAsync(app: TestApp, title: string): Promise<void> {
  await tabsOf(app, title).click({ button: "right" });
  await app.window.getByRole("menuitem", { name: "Duplicate tab", exact: true }).click();
  await expect(tabsOf(app, title), "No copy opened.").toHaveCount(2);
}

async function pressToolbarAsync(app: TestApp, name: "Back" | "Forward"): Promise<void> {
  await app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name, exact: true }).filter({ visible: true }).click();
}

test.describe("a duplicated tab", () => {
  test("stands beside the first with its history, scroll position and typed text, and leaves the first as it is", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", {
      "/": pageOf("Garden", "<a href=\"/plan\">Plan</a>"),
      "/plan": pageOf("Plan", "<input name=\"note\"><p style=\"height: 4000px\"></p><a href=\"/trees\">Trees</a>"),
      "/trees": pageOf("Trees")
    });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop") });
    await openAsync(app, garden.url("/"));
    await loadedAsync(app, ["Garden"]);
    await app.viewPages.moveAtAsync(garden.url("/"), "document.querySelector(\"a\").click(); true");
    await loadedAsync(app, ["Plan"]);
    await app.viewPages.moveAtAsync(garden.url("/plan"), "document.querySelector(\"a\").click(); true");
    await loadedAsync(app, ["Trees"]);
    await pressToolbarAsync(app, "Back");
    await loadedAsync(app, ["Plan"]);
    await app.viewPages.runAtAsync(garden.url("/plan"), `window.kept = "${FIRST}"; document.querySelector("input").focus(); document.execCommand("insertText", false, "${TYPED}");
    scrollTo(0, ${SCROLLED}); true`);
    await expect.poll(() => app.viewPages.holdsPageStateAsync(garden.url("/plan"), TYPED), { message: "The typed text never reached the tab's history." }).toBe(true);
    await openAsync(app, shop.url("/"));
    await loadedAsync(app, ["Plan", "Shop"]);
    const loads = garden.pagePaths.length;

    await duplicateAsync(app, "Plan");
    await loadedAsync(app, ["Plan", "Plan", "Shop"]);

    await expect.poll(async () => (await app.viewPages.runLoadingAsync(garden.url("/plan"), HELD)).split(", ").sort(), { message: "The copy doesn't hold what it should, or the first tab changed." })
      .toEqual([`copy | ${TYPED} | ${String(SCROLLED)}`, `${FIRST} | ${TYPED} | ${String(SCROLLED)}`]);
    const tabs = app.window.getByRole("tab");
    await expect(tabs).toHaveText([/Plan/u, /Plan/u, /Shop/u]);
    await expect(tabs.nth(1), "The copy isn't the chosen tab.").toHaveAttribute("aria-selected", "true");
    expect(garden.pagePaths.slice(loads), "More than the copy's page loaded.").toEqual(["/plan"]);

    await pressToolbarAsync(app, "Forward");
    await loadedAsync(app, ["Plan", "Shop", "Trees"]);
    await pressToolbarAsync(app, "Back");
    await loadedAsync(app, ["Plan", "Plan", "Shop"]);
    await pressToolbarAsync(app, "Back");
    await loadedAsync(app, ["Garden", "Plan", "Shop"]);
    expect(await app.viewPages.runAtAsync(garden.url("/plan"), HELD), "The first tab changed with its copy.").toBe(`${FIRST} | ${TYPED} | ${String(SCROLLED)}`);
  });

  test("takes nothing typed along from a page with a typed password", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Sign in", "<input name=\"note\"><input name=\"secret\" type=\"password\">") });
    await openAsync(app, garden.url("/"));
    await loadedAsync(app, ["Sign in"]);
    await app.viewPages.runAtAsync(garden.url("/"), `window.kept = "${FIRST}"; for (const [index, value] of ["${TYPED}", "made up"].entries()) {
      document.querySelectorAll("input")[index].focus();
      document.execCommand("insertText", false, value);
    }
    true`);
    await expect.poll(() => app.viewPages.holdsPageStateAsync(garden.url("/"), TYPED), { message: "The typed text never reached the tab's history." }).toBe(true);

    await duplicateAsync(app, "Sign in");
    await loadedAsync(app, ["Sign in", "Sign in"]);

    expect((await app.viewPages.runLoadingAsync(garden.url("/"), HELD)).split(", ").sort()).toEqual(["copy |  |  | 0", `${FIRST} | ${TYPED} | made up | 0`]);
  });

  test("loads the address of a sent form's page and doesn't send the form again", async ({ app, servers }) => {
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop", "<form method=\"post\" action=\"/order\"><input name=\"item\" value=\"Tulips\"></form>"), "/order": pageOf("Ordered") });
    await openAsync(app, shop.url("/"));
    await loadedAsync(app, ["Shop"]);
    await app.viewPages.moveAtAsync(shop.url("/"), "document.forms[0].submit(); true");
    await loadedAsync(app, ["Ordered"]);

    await duplicateAsync(app, "Ordered");
    await loadedAsync(app, ["Ordered", "Ordered"]);

    expect(shop.methodLog.filter(t => t.endsWith("/order"))).toEqual(["POST /order", "GET /order"]);
  });

  test("opens from the command list too, for the tab that shows", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden") });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop") });
    await openAsync(app, garden.url("/"));
    await loadedAsync(app, ["Garden"]);
    await openAsync(app, shop.url("/"));
    await loadedAsync(app, ["Garden", "Shop"]);

    await app.window.getByRole("button", { name: /^Search commands and settings/u }).click();
    // The commands show a moment before their field takes the focus, and until then a key goes to whatever had it.
    await expect(app.window.locator(".nol-search-pane").getByRole("combobox"), "The commands didn't open.").toBeFocused();
    await app.window.keyboard.type("Duplicate tab");
    await app.window.locator("[role=option][data-item=\"desktop.commands/browser.duplicateTab\"]").click();

    await loadedAsync(app, ["Garden", "Shop", "Shop"]);
  });

  test("counts as used by an agent when the first tab does", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden") });
    await openAsync(app, garden.url("/"));
    await loadedAsync(app, ["Garden"]);
    let tab = "";
    await expect.poll(async () => {
      tab = TAB_LINE.exec(ToolReply.textOf(await app.requestAsync("agent-double.callTool", { name: "browser_tabs", input: {} })))?.[1] ?? "";
      return tab;
    }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const callAsync = async (name: string, input: JsonObject): Promise<string> => ToolReply.textOf(await app.requestAsync("agent-double.callTool", { name, input }));
    const reference = PRESS_LINE.exec(await callAsync("browser_snapshot", { tab }))?.[1] ?? "";
    expect(reference, "The snapshot names no button.").not.toBe("");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
    await callAsync("browser_click", { tab, reference });

    await app.window.locator("nol-tab").first().click({ button: "right" });
    await app.window.getByRole("menuitem", { name: "Duplicate tab", exact: true }).click();
    await expect(app.window.getByRole("tab"), "No copy opened.").toHaveCount(2);

    const listed = await app.requestAsync("browser.readListedPages", null) as JsonObject;
    const instances = await app.window.locator(".nol-browser-page").evaluateAll(t => t.map(page => page.getAttribute("data-instance")));
    const copy = instances.find(t => t !== tab);
    expect([listed["held"], listed["opened"], listed["asking"]]).toEqual([[tab], [copy], expect.arrayContaining([tab, copy])]);
  });
});
