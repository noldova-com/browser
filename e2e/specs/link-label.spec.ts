/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import { LiveFolder } from "../fixtures/live-folder.ts";
import type { TestApp } from "../fixtures/test-app.ts";

const LABEL = "nol-browser-link-label:popover-open";
const VIEW = ".nol-browser-page-view";
const TAB_MENU = ".cdk-overlay-container nol-menu[data-place='desktop.tab']";
// The label's distance from the page's left and bottom edges, its room on the right for the scrollbar, and how far a rounded box may be off.
const EDGE = 6;
const END_EDGE = 16;
const ROUNDING = 1;

// A page with a link at its top and one in its bottom left corner, which records the presses that reach it. Its script puts the links' address
// together, so no file that keeps the page's text holds it.
function pageOf(title: string, target: string): string {
  const [first, last] = [target.slice(0, 4), target.slice(4)];
  return `<!doctype html><title>${title}</title><body style="margin:0;height:3000px">`
    + "<a class=\"link\" style=\"display:block;width:200px;height:40px\">Top</a>"
    + "<a class=\"link\" style=\"position:fixed;left:0;bottom:0;width:60px;height:30px\">Low</a>"
    + `<script>for (const link of document.querySelectorAll(".link")) link.href = "/${first}" + "${last}";`
    + "window.presses = []; addEventListener('mousedown', t => presses.push([t.clientX, t.clientY].map(Math.round).join(' ')), true);</script>";
}

class PageBox {
  public readonly x: number;
  public readonly y: number;
  public readonly width: number;
  public readonly height: number;

  private constructor(x: number, y: number, width: number, height: number) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  public static async ofAsync(element: Locator): Promise<PageBox> {
    const box = await element.boundingBox();
    if (Object.isNull(box))
      throw new Error("The element has no box.");
    return new PageBox(box.x, box.y, box.width, box.height);
  }

  public get right(): number {
    return this.x + this.width;
  }

  public get bottom(): number {
    return this.y + this.height;
  }
}

async function openAsync(app: TestApp, site: FixtureServer, page: string, title: string): Promise<string> {
  const instance = await app.openPageAsync(site.url(page));
  await expect.poll(async () => (await app.viewPages.listAsync()).some(t => t.url === site.url(page) && t.title === title && !t.isLoading), { message: `The view never showed ${title}.` }).toBe(true);
  await expect.poll(() => app.viewPages.runAtAsync(site.url(page), "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: `${title} never painted.` }).toBe("true");
  return instance;
}

function shownView(app: TestApp): Locator {
  return app.window.locator(VIEW).filter({ visible: true });
}

interface ILinkTeller {
  getType(): string;
  on(event: "update-target-url", listener: (event: unknown, url: string) => void): unknown;
}

// Keeps each link the engine tells of the one page's view, in the app's main process.
async function hearLinksAsync(app: TestApp): Promise<void> {
  await app.application.evaluate(({ webContents }) => {
    const told: string[] = [];
    Object.assign(globalThis, { nolToldLinks: told });
    const pages: ILinkTeller[] = webContents.getAllWebContents().filter((t: ILinkTeller) => t.getType() === "webview");
    for (const page of pages)
      page.on("update-target-url", (_event, url) => void told.push(`told '${url}'`));
  });
}

async function toldLinksAsync(app: TestApp): Promise<readonly string[]> {
  return await app.application.evaluate(() => (globalThis as unknown as { nolToldLinks: string[] }).nolToldLinks);
}

async function splitRightAsync(app: TestApp, instance: string): Promise<void> {
  await app.window.locator(`nol-tab[data-tab-key="document/browser.page/${instance}"]`).click({ button: "right" });
  const menu = app.window.locator(TAB_MENU);
  await menu.getByRole("menuitem", { name: "Split", exact: true }).click();
  await app.window.getByRole("menuitem", { name: "Split right" }).click();
  await expect(shownView(app)).toHaveCount(2);
}

test.describe("the label with a link's address", () => {
  test("comes over the page's corner for the link under the mouse, takes no press and no wheel from the page, and goes with the mouse", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs", "tea/green") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "Docs");
    const view = await PageBox.ofAsync(shownView(app));
    const label = app.window.locator(LABEL);
    await app.window.mouse.move(view.x + 300, view.y + 200);
    await expect(label).toHaveCount(0);

    await app.window.mouse.move(view.x + 50, view.y + 20);

    await expect(label).toHaveText(docs.url("/tea/green"));
    const box = await PageBox.ofAsync(label);
    expect([Math.abs(box.x - view.x - EDGE), Math.abs(view.bottom - box.bottom - EDGE)].every(t => t <= ROUNDING), "The label isn't in the page's bottom left corner.").toBe(true);
    const [x, y] = [view.x + 100, box.y + box.height / 2];
    expect(await app.window.evaluate(([left = 0, top = 0]) => document.elementFromPoint(left, top)?.tagName, [x, y]), "The label is what the mouse meets, not the page.").toBe("WEBVIEW");
    await app.window.mouse.click(x, y);
    await expect.poll(() => app.viewPages.runAsync("presses.join()"), { message: "The press on the label's place never reached the page." }).toBe(`${Math.round(x - view.x)} ${Math.round(y - view.y)}`);
    await expect(label).toHaveCount(0);
    await app.window.mouse.move(view.x + 50, view.y + 20);
    await expect(label).toHaveCount(1);
    await app.window.mouse.move(x, y);
    await app.window.mouse.wheel(0, 200);
    await expect.poll(() => app.viewPages.runAsync("scrollY"), { message: "The wheel over the label's place never reached the page." }).not.toBe("0");
  });

  test("stands in the right corner for a link in the left one", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs", "tea/green") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "Docs");
    const view = await PageBox.ofAsync(shownView(app));

    await app.window.mouse.move(view.x + 30, view.bottom - 15);

    await expect(app.window.locator(LABEL)).toHaveText(docs.url("/tea/green"));
    const box = await PageBox.ofAsync(app.window.locator(LABEL));
    expect(Math.abs(view.right - box.right - END_EDGE), "The label isn't in the page's bottom right corner.").toBeLessThanOrEqual(ROUNDING);
  });

  test("shows in a split window over the page whose link it is", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/one": pageOf("One", "tea/green"), "/two": pageOf("Two", "tea/black") });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.resizeAsync(960, 640);
    await openAsync(app, docs, "/one", "One");
    await splitRightAsync(app, await openAsync(app, docs, "/two", "Two"));

    for (const [index, target] of ["/tea/green", "/tea/black"].entries()) {
      const view = await PageBox.ofAsync(shownView(app).nth(index));
      let moves = 0;
      await expect(async () => {
        moves += 1;
        await app.window.mouse.move(view.x + 50 + moves % 2, view.y + 20);
        await expect(app.window.locator(LABEL)).toHaveText(docs.url(target), { timeout: 1000 });
      }, `No label came for ${target}.`).toPass({ timeout: 20_000 });
      const box = await PageBox.ofAsync(app.window.locator(LABEL));
      expect([box.x >= view.x, box.right <= view.right], `The label for ${target} isn't over its page.`).toEqual([true, true]);
      // A test's mouse never tells a page that it left it, so it leaves the link inside the page.
      await app.window.mouse.move(view.x + 50, view.y + 200);
      await expect(app.window.locator(LABEL)).toHaveCount(0);
    }
  });

  test("doesn't stay over another tab that comes forward", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs", "tea/green"), "/plain": "<!doctype html><title>Plain</title><p>No link here</p>" });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "Docs");
    const view = await PageBox.ofAsync(shownView(app));
    await app.window.mouse.move(view.x + 50, view.y + 20);
    await expect(app.window.locator(LABEL).filter({ visible: true })).toHaveCount(1);

    await openAsync(app, docs, "/plain", "Plain");

    await expect(app.window.locator(LABEL).filter({ visible: true })).toHaveCount(0);
  });

  test("shows over a page in full screen", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs", "tea/green") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "Docs");
    // Desktop lets a page fill the screen only after the person pressed something in it.
    await app.viewPages.runAsync("addEventListener('click', () => void document.documentElement.requestFullscreen(), { once: true })");
    await hearLinksAsync(app);
    const place = await PageBox.ofAsync(shownView(app));
    await app.window.mouse.click(place.x + 300, place.y + 200);
    // The engine fills the screen with what the view holds, so the view's own box stays as it was.
    await expect.poll(() => app.window.evaluate(() => [document.elementFromPoint(2, 2)?.tagName, document.elementFromPoint(innerWidth - 2, innerHeight - 2)?.tagName]), { message: "The page never filled the screen." })
      .toEqual(["WEBVIEW", "WEBVIEW"]);

    // The window still changes its size on its way to the full screen, and a move in between can reach the page and yet bring no label, so the mouse
    // moves on until the label stands in its place. Without a label, the test says whether the page felt the mouse and which links the engine told.
    let moves = 0;
    await expect.poll(async () => {
      moves += 1;
      await app.window.mouse.move(50 + moves % 2, 20);
      const labels = await app.window.locator(LABEL).evaluateAll((found, [edge, rounding]) => found.map(t => {
        const box = t.getBoundingClientRect();
        return [t.textContent, [box.left, innerHeight - box.bottom].every(gap => Math.abs(gap - edge) <= rounding) ? "in the corner" : `at ${box.left} ${box.bottom} of ${innerHeight}`];
      }), [EDGE, ROUNDING] as const);
      return labels.length > 0 ? labels : [["no label", `the link is hovered: ${await app.viewPages.runAsync("document.querySelector('a:hover') !== null")}`, ...await toldLinksAsync(app)]];
    }, { message: "The label never showed the link's address in the screen's bottom left corner." }).toEqual([[docs.url("/tea/green"), "in the corner"]]);
  });

  test("leaves the address in no file and no log of the app", async ({ app, quitChecks, servers }) => {
    const target = "unkept-7431";
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs", target) });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "Docs");
    const view = await PageBox.ofAsync(shownView(app));
    await app.window.mouse.move(view.x + 50, view.y + 20);
    await expect(app.window.locator(LABEL)).toHaveText(docs.url(`/${target}`));
    await app.window.mouse.move(view.x + 300, view.y + 200);
    await expect(app.window.locator(LABEL)).toHaveCount(0);

    quitChecks.add(async () => {
      for (const folder of [app.dataDirectory, app.deviceDirectory]) {
        const files = (await LiveFolder.entriesAsync(folder)).filter(t => t.isFile()).map(t => path.join(t.parentPath, t.name));
        expect(files, `${folder} has no file.`).not.toEqual([]);
        for (const file of files)
          expect((await LiveFolder.readAsync(file))?.includes(target) ?? false, `${file} holds the link's address.`).toBe(false);
      }
    });
  });
});
