/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const VIEW = ".nol-browser-page-view";
const FIND_FIELD = "nol-browser-find-bar input";
const GARDEN = "<!doctype html><title>Garden</title><body style=\"margin:0;height:400px\">"
  + "<a href=\"/shade\" style=\"display:block;width:120px;height:40px\">Shade</a><img src=\"/hills.svg\" style=\"display:block;width:120px;height:60px\"><p id=\"plants\" style=\"margin:0;width:120px;height:40px\">Ferns and moss</p></body>";
const HILLS = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"60\"><rect width=\"120\" height=\"60\" fill=\"green\"/></svg>";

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

test.describe("the menu of a page", () => {
  test("a right click offers Browser's rows for a link, a picture, selected text and the page, which open tabs behind the page, load it again and open the find bar", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": GARDEN, "/shade": "<!doctype html><title>Shade</title>" });
    docs.serve("/hills.svg", HILLS, { "content-type": "image/svg+xml" });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.openPageAsync(docs.url("/"));
    await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url("/"), "Garden")]);
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "performance.getEntriesByName(\"first-contentful-paint\").length > 0")).toBe("true");
    const menu = new PageMenu(app);

    expect(await menu.openAsync(300, 200)).toEqual(["Back", "Reload", "Find on page", "Copy page address"]);
    await menu.closeAsync();
    expect(await menu.openAsync(60, 70)).toEqual(["Open picture in a new tab", "Copy picture", "Copy picture address"]);
    await menu.closeAsync();
    await app.viewPages.runAtAsync(docs.url("/"), "getSelection().selectAllChildren(document.getElementById(\"plants\")); \"\"");
    expect(await menu.openAsync(20, 110)).toContain("Search the web for “Ferns and moss”");
    await menu.closeAsync();
    expect((await menu.openAsync(20, 10)).slice(0, 3)).toEqual(["Open in a new tab", "Open in external browser", "Copy link address"]);
    await menu.pressAsync("Open in a new tab");

    await expect(app.window.getByRole("tab", { name: "Shade" }).or(app.window.getByRole("tab", { name: docs.url("/shade") }))).toHaveCount(1);
    await expect(app.window.locator(VIEW).filter({ visible: true })).toHaveCount(1);
    await app.viewPages.runAtAsync(docs.url("/"), "globalThis.isOld = true");
    await menu.openAsync(300, 200);
    await menu.pressAsync("Reload");
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "globalThis.isOld === undefined && document.readyState === \"complete\"")).toBe("true");
    await menu.openAsync(300, 200);
    await menu.pressAsync("Find on page");
    await expect(app.window.locator(`${FIND_FIELD}:focus`)).toHaveCount(1);
  });
});
