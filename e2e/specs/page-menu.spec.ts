/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { SharedAgent } from "../fixtures/shared-agent.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const VIEW = ".nol-browser-page-view";
const FIND_FIELD = "nol-browser-find-bar input";
const GARDEN = "<!doctype html><title>Garden</title><body style=\"margin:0;height:400px\">"
  + "<a href=\"/shade\" style=\"display:block;width:120px;height:40px\">Shade</a><img src=\"/hills.svg\" style=\"display:block;width:120px;height:60px\"><p id=\"plants\" style=\"margin:0;width:120px;height:40px\">Ferns and moss</p></body>";
const HILLS = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"60\"><rect width=\"120\" height=\"60\" fill=\"green\"/></svg>";
const ORDER = "<!doctype html><title>Order</title><body style=\"margin:0\">"
  + "<form method=\"post\" action=\"/order\"><button style=\"width:200px;height:100px\">Order</button></form>";
const SEARCH = "Search the web for “Ferns and moss”";

// The menu Noldova Desktop opens on a page's right click.
class PageMenu {
  private readonly app: TestApp;
  private readonly menu: Locator;

  public constructor(app: TestApp) {
    this.app = app;
    this.menu = app.window.locator(".cdk-overlay-container nol-menu");
  }

  public async openAsync(x: number, y: number): Promise<readonly string[]> {
    const box = await this.app.window.locator(VIEW).filter({ visible: true }).boundingBox();
    if (Object.isNull(box))
      throw new Error("The page's view has no box.");
    await this.app.window.mouse.click(box.x + x, box.y + y, { button: "right" });
    await expect(this.menu).toBeVisible();
    return this.menu.locator(".nol-menu-item-label").allTextContents();
  }

  public async closeAsync(): Promise<void> {
    await this.app.window.keyboard.press("Escape");
    await expect(this.menu).toHaveCount(0);
  }

  public async pressAsync(name: string): Promise<void> {
    await this.menu.getByRole("menuitem", { name, exact: true }).click();
    await expect(this.menu).toHaveCount(0);
  }
}

// The engine drops a press on a new page until the page's first content is painted.
async function expectPaintedAsync(app: TestApp, url: string): Promise<void> {
  await expect.poll(() => app.viewPages.runAtAsync(url, "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted its content." }).toBe("true");
}

test.describe("the menu of a page", () => {
  test("a right click offers Browser's rows for a link, a picture, selected text and the page, which open tabs behind the page, load it again and open the find bar", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": GARDEN, "/shade": "<!doctype html><title>Shade</title>" });
    docs.serve("/hills.svg", HILLS, { "content-type": "image/svg+xml" });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.openPageAsync(docs.url("/"));
    await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url("/"), "Garden")]);
    await expectPaintedAsync(app, docs.url("/"));
    const menu = new PageMenu(app);

    expect(await menu.openAsync(300, 200)).toEqual(["Reload", "Find on page", "Copy page address", "Inspect"]);
    await menu.closeAsync();
    expect(await menu.openAsync(60, 70)).toEqual(["Open picture in a new tab", "Copy picture", "Copy picture address", "Inspect"]);
    await menu.pressAsync("Open picture in a new tab");
    await expect(app.window.getByRole("tab", { name: "hills.svg" })).toHaveCount(1);
    await app.viewPages.runAtAsync(docs.url("/"), "getSelection().selectAllChildren(document.getElementById(\"plants\")); \"\"");
    expect(await menu.openAsync(20, 110)).toContain(SEARCH);
    await menu.closeAsync();
    expect((await menu.openAsync(20, 10)).slice(0, 3)).toEqual(["Open in a new tab", "Open in external browser", "Copy link address"]);
    await menu.pressAsync("Open in a new tab");

    await expect(app.window.getByRole("tab", { name: "Shade" }).or(app.window.getByRole("tab", { name: docs.url("/shade") }))).toHaveCount(1);
    await expect(app.window.locator(VIEW).filter({ visible: true })).toHaveCount(1);
    // A right click away from the selected text keeps it selected on Linux, and the menu then has the text's rows.
    await app.viewPages.runAtAsync(docs.url("/"), "getSelection().removeAllRanges(); globalThis.isOld = true");
    await menu.openAsync(300, 200);
    await menu.pressAsync("Reload");
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "globalThis.isOld === undefined && document.readyState === \"complete\"")).toBe("true");
    await expectPaintedAsync(app, docs.url("/"));
    await menu.openAsync(300, 200);
    await menu.pressAsync("Find on page");
    await expect(app.window.locator(`${FIND_FIELD}:focus`)).toHaveCount(1);
    // The menu gives the page its focus back first, and Noldova Desktop runs the row's command after that, so what the person types stays in the field.
    await app.window.keyboard.type("moss");
    await expect(app.window.locator(FIND_FIELD), "The text typed after Find on page went elsewhere.").toHaveValue("moss");
    await expect(app.window.locator(`${FIND_FIELD}:focus`), "The find bar lost the focus after Find on page.").toHaveCount(1);
  });

  test("Back and Forward go through the tab's history, and Reload asks before it sends a form again", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": ORDER, "/order": "<!doctype html><title>Thanks</title><p>Thanks</p>" });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.openPageAsync(docs.url("/"));
    const expectPageAsync = async (path: string, title: string): Promise<void> => {
      await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url(path), title)]);
      await expectPaintedAsync(app, docs.url(path));
    };
    await expectPageAsync("/", "Order");
    const menu = new PageMenu(app);
    await app.window.locator(VIEW).filter({ visible: true }).click({ position: { x: 100, y: 50 } });
    await expectPageAsync("/order", "Thanks");
    const question = app.window.getByRole("heading", { name: /^Send the form to docs\.localhost\S* again\?$/u });

    await menu.openAsync(300, 200);
    await menu.pressAsync("Reload");
    await expect(question, "The menu's Reload didn't ask before it sends the form again.").toBeVisible();
    // Noldova Desktop ignores a press in the question's first half second, so the button is pressed until the question goes.
    const cancel = app.window.getByRole("button", { name: "Cancel", exact: true });
    await expect(async () => {
      if (await cancel.count() > 0)
        await cancel.click({ timeout: 1000 });
      expect(await question.count()).toBe(0);
    }).toPass({ timeout: 10_000 });
    expect(docs.methodLog.filter(t => t.startsWith("POST")), "The form was sent again.").toHaveLength(1);
    await menu.openAsync(300, 200);
    await menu.pressAsync("Back");
    await expectPageAsync("/", "Order");
    expect(await menu.openAsync(300, 200)).toContain("Forward");
    await menu.closeAsync();
  });

  test("the menu has no search for the selected text in a tab an agent uses", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": `${GARDEN}<button style="display:block">Water</button>` });
    docs.serve("/hills.svg", HILLS, { "content-type": "image/svg+xml" });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.requestAsync("agent-double.shareTab", { url: docs.url("/"), agentName: SharedAgent.NAME });
    const agent = await SharedAgent.meetAsync(app);
    await agent.clickAsync("button \"Water\"");
    await expectPaintedAsync(app, docs.url("/"));

    await app.viewPages.runAtAsync(docs.url("/"), "getSelection().selectAllChildren(document.getElementById(\"plants\")); \"\"");
    const rows = await new PageMenu(app).openAsync(20, 110);

    expect(rows).toContain("Copy");
    expect(rows, "The menu offers a search in a tab an agent uses.").not.toContain(SEARCH);
  });
});
