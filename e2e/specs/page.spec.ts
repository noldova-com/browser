/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator, Page } from "playwright/test";

import { AppBrowser } from "../fixtures/app-browser.ts";
import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import { type TestApp, WindowSize } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";
import { ViewRequest } from "../fixtures/view-requests.ts";

const VIEW = ".nol-browser-page-view";
const PAGE_AREA = ".nol-browser-page-area";
const STATE_HEADING = ".nol-browser-page-state-heading";
const STATE_ACTION = ".nol-browser-page-state-action";
const NOTICE_MESSAGE = ".nol-browser-request-notice-message";
const TAB_MENU = ".cdk-overlay-container nol-menu[data-place='desktop.tab']";
const SIZES: readonly WindowSize[] = [new WindowSize(960, 640), new WindowSize(720, 540)];

// A page with a field and a counter its own timer moves, so a test sees that the page kept its state and kept running.
const PAGE = (title: string): string => `<!doctype html><title>${title}</title><body style="margin:0;height:3000px">`
  + "<input id=\"field\" aria-label=\"Field\"><script>window.ticks = 0; setInterval(() => ticks++, 20);</script>";

// A page whose link fills its top left and that records each mousedown that reaches it.
const LINK_PAGE = (href: string): string => `<!doctype html><title>One</title><body style="margin:0"><a href="${href}" style="display:block;width:200px;height:40px">Out</a>`
  + "<script>window.downs = 0; addEventListener('mousedown', () => downs++, true);</script>";

// A page whose script sends its form.
const FORM_PAGE = (action: string): string => `<!doctype html><title>Order</title><form method="post" action="${action}"><input name="item" value="tea"></form>`;

// Each shown view's address, the box of the element that holds it and the box of its page, in the window's CSS pixels; a view the pane
// hides, as it does under a failed load or a crash, stays in its element, hidden.
interface IShownView {
  readonly url: string;
  readonly host: readonly number[];
  readonly guest: readonly number[];
}

function tabOf(app: TestApp, instance: string): Locator {
  return app.window.locator(`nol-tab[data-tab-key="document/browser.page/${instance}"]`);
}

// The engine gives a page that can't be reached no origin, so the question can't name the site.
function sendAgainQuestionOf(app: TestApp): Locator {
  return app.window.getByRole("heading", { name: "Send the form again?", exact: true });
}

// Noldova Desktop ignores a press in the question's first half second, so the button is pressed until the question goes.
async function answerSendAgainAsync(app: TestApp, name: "Cancel" | "Send again"): Promise<void> {
  const button = app.window.getByRole("button", { name, exact: true });
  await expect(async () => {
    if (await button.count() > 0)
      await button.click({ timeout: 1000 });
    expect(await sendAgainQuestionOf(app).count()).toBe(0);
  }).toPass({ timeout: 10_000 });
}

async function shownViewsAsync(window: Page): Promise<readonly IShownView[]> {
  return window.evaluate((selector: string): IShownView[] => {
    const boxOf = (element: Element): number[] => {
      const box = element.getBoundingClientRect();
      return [box.x, box.y, box.width, box.height].map(t => Math.round(t));
    };
    const shown: IShownView[] = [];
    for (const host of document.querySelectorAll(selector)) {
      const guest = host.querySelector("webview");
      if (guest === null || !guest.checkVisibility({ visibilityProperty: true }))
        continue;
      // A view that moved has no address until its new page attaches, and its getURL throws until then.
      let url = "";
      try {
        url = "getURL" in guest && typeof guest.getURL === "function" ? String(guest.getURL()) : "";
      }
      catch {
        url = "";
      }
      shown.push({ url, host: boxOf(host), guest: boxOf(guest) });
    }
    return shown.sort((a, b) => (a.host[0] ?? 0) - (b.host[0] ?? 0));
  }, VIEW);
}

// Each page's own size, as its script reads it, which matches its view's box only once the view has been laid out again.
// A move between groups destroys the page's old view and opens a new one, so the size reads as none while the window still shows the old
// view's address with no page in the main process, or while the old view closes under the read.
async function pageSizeAsync(app: TestApp, url: string): Promise<readonly number[]> {
  try {
    return (await app.viewPages.runAtAsync(url, "innerWidth + ' ' + innerHeight")).split(" ").map(Number);
  }
  catch (error: unknown) {
    // Playwright puts its own prefix before the main process's message, and that process's stack after it.
    if (error instanceof Error && [`The app has 0 views at ${url}, not one.`, `The view at ${url} closed.`].some(t => error.message.includes(t)))
      return [];
    throw error;
  }
}

async function expectFollowedAsync(app: TestApp, urls: readonly string[], what: string): Promise<readonly IShownView[]> {
  await expect.poll(async () => {
    const shown = await shownViewsAsync(app.window);
    return Promise.all(shown.map(async t => [t.url, t.guest.join(" ") === t.host.join(" "), t.url !== "" && (await pageSizeAsync(app, t.url)).join(" ") === t.host.slice(2).join(" ")]));
  }, { message: `The views didn't follow their documents ${what}.` }).toEqual(urls.map(t => [t, true, true]));
  return shownViewsAsync(app.window);
}

async function openAsync(app: TestApp, docs: FixtureServer, path: string, title: string): Promise<string> {
  const instance = await app.openPageAsync(docs.url(path));
  await expect.poll(async () => (await app.viewPages.listAsync()).some(t => t.url === docs.url(path) && t.title === title && !t.isLoading)).toBe(true);
  return instance;
}

async function chooseRowAsync(window: Page, label: string, key: string = "Enter"): Promise<void> {
  for (let step = 0; step < 12; step++) {
    if ((await window.evaluate(() => document.activeElement?.textContent?.trim() ?? "")).includes(label)) {
      await window.keyboard.press(key);
      return;
    }
    await window.keyboard.press("ArrowDown");
  }
  throw new Error(`The menu has no row ${label}.`);
}

// A row of the tab's menu, by the start of its label, and the key that chooses it: Enter runs it, and ArrowRight opens its submenu.
class MenuRow {
  public readonly label: string;
  public readonly key: string;

  public constructor(label: string, key: string) {
    this.label = label;
    this.key = key;
  }
}

async function runTabMenuAsync(app: TestApp, instance: string, rows: readonly MenuRow[]): Promise<void> {
  await tabOf(app, instance).focus();
  await app.window.keyboard.press("Shift+F10");
  await expect(app.window.locator(TAB_MENU)).toBeVisible();
  for (const row of rows)
    await chooseRowAsync(app.window, row.label, row.key);
}

// Whether the element at the box's centre in the window belongs to the element the box is of, and that centre lies on a shown view.
async function liesOverViewAsync(window: Page, over: Locator): Promise<readonly boolean[]> {
  const box = await over.boundingBox();
  if (box === null)
    throw new Error("The element over the view has no box.");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const onTop = await over.evaluate((element: Element, point: readonly number[]): boolean => element.contains(document.elementFromPoint(point[0] ?? 0, point[1] ?? 0)), [x, y]);
  const onView = (await shownViewsAsync(window)).some(t => {
    const [left = 0, top = 0, width = 0, height = 0] = t.host;
    return x >= left && x < left + width && y >= top && y < top + height;
  });
  return [onTop, onView];
}

async function ticksAsync(app: TestApp, url: string): Promise<number> {
  return Number(await app.viewPages.runAtAsync(url, "String(ticks)"));
}

test.describe("the page's view", () => {
  test("fills its document's area as the window grows and shrinks", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "One");

    for (const size of SIZES) {
      await app.resizeAsync(size.width, size.height);
      await expectFollowedAsync(app, [docs.url("/")], `at ${String(size.width)} by ${String(size.height)}`);
    }
  });

  test("follows its document to a group of its own and back, with its field and scroll kept, while the other page's view follows its own", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/one": PAGE("One"), "/two": PAGE("Two") });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.resizeAsync(960, 640);
    await openAsync(app, docs, "/two", "Two");
    const one = await openAsync(app, docs, "/one", "One");
    const full = await expectFollowedAsync(app, [docs.url("/one")], "before the split");
    // A click into the view at times doesn't give its field the focus, about once in forty runs (#110), so the text goes in through the
    // page's own editing, as typing does.
    await app.viewPages.runAtAsync(docs.url("/one"), "document.getElementById('field').focus(); document.execCommand('insertText', false, 'kept')");
    await app.viewPages.runAtAsync(docs.url("/one"), "scrollTo(0, 400); true");
    expect(await app.viewPages.runAtAsync(docs.url("/one"), "document.getElementById('field').value + ' ' + scrollY"), "The typed text didn't reach the field.").toBe("kept 400");
    // A moved view gets a new page, which Noldova Desktop restores from what the page last committed to its history.
    await expect.poll(() => app.viewPages.holdsPageStateAsync(docs.url("/one"), "kept"), { message: "The page never committed the typed text." }).toBe(true);

    await runTabMenuAsync(app, one, [new MenuRow("Split", "ArrowRight"), new MenuRow("Split right", "Enter")]);

    const [left, right] = await expectFollowedAsync(app, [docs.url("/two"), docs.url("/one")], "after the split");
    expect([(right?.host[0] ?? 0) > (left?.host[0] ?? 0) + (left?.host[2] ?? 0) - 1, (right?.host[2] ?? 0) < (full[0]?.host[2] ?? 0)], "The split page isn't in a group to the right.")
      .toEqual([true, true]);
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/one"), "document.getElementById('field').value + ' ' + scrollY"), { message: "The page lost its field or scroll after the split." })
      .toBe("kept 400");
    // The restored page's history holds no field value until the page commits again, about a second after the restore.
    await expect.poll(() => app.viewPages.holdsPageStateAsync(docs.url("/one"), "kept"), { message: "The restored page never committed the field's value." }).toBe(true);

    await runTabMenuAsync(app, one, [new MenuRow("Move to previous group", "Enter")]);

    const [back] = await expectFollowedAsync(app, [docs.url("/one")], "after the move back");
    expect(back?.host, "The page's view isn't where it was before the split.").toEqual(full[0]?.host);
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/one"), "document.getElementById('field').value + ' ' + scrollY"), { message: "The page lost its field or scroll after the move back." })
      .toBe("kept 400");
  });

  test("lies under the toolbar's menu and the clear-data dialog, which the page doesn't stop", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "One");
    const url = docs.url("/");

    await app.window.locator(".nol-browser-toolbar-more").click();
    const menu = app.window.getByRole("menu");
    await expect(menu).toBeVisible();

    expect(await liesOverViewAsync(app.window, menu), "The menu isn't drawn over the view.").toEqual([true, true]);
    const beforeMenu = await ticksAsync(app, url);
    await expect.poll(() => ticksAsync(app, url), { message: "The page stopped under the menu." }).toBeGreaterThan(beforeMenu);

    await menu.getByRole("menuitem", { name: "Clear browsing data…", exact: true }).click();
    const dialog = app.window.getByRole("dialog", { name: "Clear browsing data", exact: true });
    await expect(dialog).toBeVisible();

    expect(await liesOverViewAsync(app.window, dialog), "The dialog isn't drawn over the view.").toEqual([true, true]);
    const beforeDialog = await ticksAsync(app, url);
    await expect.poll(() => ticksAsync(app, url), { message: "The page stopped under the dialog." }).toBeGreaterThan(beforeDialog);
    await app.window.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expectFollowedAsync(app, [url], "after the dialog closed");
  });
});

test.describe("the pane", () => {
  test("shows the page loading, with Stop, while its answer is held, and the page once it comes", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One"), "/slow": PAGE("Slow") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "One");
    const release = docs.hold("/slow");

    await app.viewPages.moveAtAsync(docs.url("/"), "location.href = '/slow'; true");

    await expect(app.window.locator(PAGE_AREA).filter({ visible: true }), "The page area never said it was busy.").toHaveAttribute("aria-busy", "true");
    await expect(app.window.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
    await expect(app.window.getByRole("progressbar"), "A line shows while the page loads.").toHaveCount(0);
    expect(await shownViewsAsync(app.window), "The view didn't stay shown while the page loads.").toHaveLength(1);
    release();
    await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url("/slow"), "Slow")]);
    await expect(app.window.locator(PAGE_AREA).filter({ visible: true })).not.toHaveAttribute("aria-busy", "true");
    await expect(app.window.getByRole("button", { name: "Reload", exact: true })).toBeVisible();
  });

  test("shows a load that failed, with Try again, and no view", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One") });
    const gone = await servers.startAsync("gone.localhost", { "/": PAGE("Gone") });
    await app.allowLocalSitesAsync([docs.origin, gone.origin]);
    await openAsync(app, docs, "/", "One");
    const [host, target] = [`gone.localhost:${String(gone.port)}`, gone.url("/")];
    await gone.closeAsync();

    await app.viewPages.moveAtAsync(docs.url("/"), `location.href = ${JSON.stringify(target)}; true`);

    await expect(app.window.locator(STATE_HEADING)).toHaveText(`Can't reach ${host}`);
    await expect(app.window.locator(STATE_ACTION).filter({ hasText: "Try again" })).toBeVisible();
    expect(await shownViewsAsync(app.window), "The failed page's view is still shown.").toEqual([]);
  });

  test("asks before it sends the form of a page that can't be reached again, and sends it only after the person's yes", async ({ app, servers }) => {
    const gone = await servers.startAsync("gone.localhost", { "/order": PAGE("Ordered") });
    const docs = await servers.startAsync("docs.localhost", { "/": FORM_PAGE(gone.url("/order")) });
    await app.allowLocalSitesAsync([docs.origin, gone.origin]);
    await openAsync(app, docs, "/", "Order");
    await gone.closeAsync();
    const heading = app.window.locator(STATE_HEADING);
    const question = sendAgainQuestionOf(app);
    await app.viewPages.moveAtAsync(docs.url("/"), "document.forms[0].submit(); true");
    await expect(heading).toHaveText(`Can't reach gone.localhost:${String(gone.port)}`);
    await gone.reopenAsync();

    await app.window.locator(STATE_ACTION).filter({ hasText: "Try again" }).click();
    await expect(question, "Try again didn't ask before it sends the form again.").toBeVisible();
    await test.info().attach("The question over the page that can't be reached", { body: await app.window.screenshot(), contentType: "image/png" });
    await answerSendAgainAsync(app, "Cancel");
    await expect(heading, "The failed load's state didn't come back after Cancel.").toHaveText(`Can't reach gone.localhost:${String(gone.port)}`);
    await expect(app.window.getByRole("button", { name: "Reload", exact: true }), "Reload didn't get the focus after Cancel.").toBeFocused();
    expect(await shownViewsAsync(app.window), "The failed page's view still shows after Cancel.").toEqual([]);

    await app.window.getByRole("button", { name: "Reload", exact: true }).click();
    await expect(question, "Reload didn't ask before it sends the form again.").toBeVisible();
    expect(gone.methodLog, "The form was sent without the person's yes.").toEqual([]);
    await answerSendAgainAsync(app, "Send again");

    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The form's page didn't load." }).toEqual(["Ordered"]);
    await expect(heading).toHaveCount(0);
    expect(gone.methodLog.filter(t => t.endsWith("/order")), "The form wasn't sent once.").toEqual(["POST /order"]);
  });

  test("asks before it sends a form again when Try again is pressed while the engine still loads its error page", async ({ app, servers }) => {
    const gone = await servers.startAsync("gone.localhost", { "/order": PAGE("Ordered") });
    const docs = await servers.startAsync("docs.localhost", { "/": FORM_PAGE(gone.url("/order")) });
    await app.allowLocalSitesAsync([docs.origin, gone.origin]);
    await openAsync(app, docs, "/", "Order");
    await gone.closeAsync();
    await app.viewPages.holdFailedLoadAsync(gone.url("/order"));
    await app.viewPages.moveAtAsync(docs.url("/"), "document.forms[0].submit(); true");
    const tryAgain = app.window.locator(STATE_ACTION).filter({ hasText: "Try again" });
    await expect(tryAgain).toBeVisible();
    // The site answers again, so it would hear a form sent before the person's yes.
    await gone.reopenAsync();

    await tryAgain.click();

    await expect(sendAgainQuestionOf(app), "Try again didn't ask before it sends the form again.").toBeVisible();
    expect((await app.viewPages.heldReloadsAsync())[0], "Try again didn't reload while the form's failed load was held.").toBe(gone.url("/order"));
    await answerSendAgainAsync(app, "Cancel");
    await expect(app.window.locator(STATE_HEADING), "The failed load's state didn't come back after Cancel.").toHaveText(`Can't reach gone.localhost:${String(gone.port)}`);
    expect(gone.methodLog, "The form was sent without the person's yes.").toEqual([]);
  });

  test("shows a navigation the base refused, naming its origin, and no view", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One") });
    const other = await servers.startAsync("other.localhost", { "/": PAGE("Other") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "One");

    await app.viewPages.runAtAsync(docs.url("/"), `location.href = ${JSON.stringify(other.url("/"))}; true`);

    await expect(app.window.locator(STATE_HEADING)).toHaveText(AppBrowser.saying(`doesn't open ${other.origin}`));
    expect([await shownViewsAsync(app.window), other.requests], "The refused page's view is shown, or its site got a request.").toEqual([[], []]);
  });

  test("says in the tab's notice that a person's link click to a local site Settings doesn't name opens only once Settings names it, and the site gets no request", async ({ app, servers }) => {
    const other = await servers.startAsync("other.localhost", { "/": PAGE("Other") });
    const target = other.url("/");
    const docs = await servers.startAsync("docs.localhost", { "/": LINK_PAGE(target) });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "One");
    const [view] = await expectFollowedAsync(app, [docs.url("/")], "before the click");
    const notice = app.window.locator(NOTICE_MESSAGE).filter({ visible: true });

    // A click right after a page opens at times never reaches it (desktop#305), so the click comes again only while the page has had none.
    await expect.poll(async () => {
      const shown = await notice.allTextContents();
      if (shown.length === 0 && await app.viewPages.runAtAsync(docs.url("/"), "String(downs)") === "0")
        await app.window.mouse.click((view?.host[0] ?? 0) + 20, (view?.host[1] ?? 0) + 20);
      return shown;
    }, { message: "The tab's notice never said the local site needs Settings." })
      .toEqual([expect.stringContaining("opens an address on this computer or its network only once Settings names its site, under Sites on this computer or network.")]);
    // The record holds only ended requests, so it is read once none is in flight.
    await expect.poll(() => app.viewRequests.inFlightAsync(), { message: "A request of the view never ended." }).toEqual([]);
    const records = await app.viewRequests.peekAsync();
    expect(records, "The main process's record doesn't show the page loaded, so it can't show the refused site's absence.").toContainEqual(new ViewRequest(docs.url("/"), null));
    const requests = records.filter(t => t.url === target && t.error !== "net::ERR_BLOCKED_BY_CLIENT");
    expect([await app.viewPages.listAsync(), other.requests, requests], "The page left, or the local site got a request.").toEqual([[new ViewPage(docs.url("/"), "One")], [], []]);
  });

  test("shows a page the base gave no view as unavailable, with no way to load it, and the next page, given its view, loads", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One"), "/two": PAGE("Two") });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.window.evaluate(() => {
      globalThis.browserTestViewOpenFailures = 1;
    });

    const instance = await app.openPageAsync(docs.url("/"));
    // The pane shows the page's tab before it asks the base for a view, so the count, back at 0, is what says the open has failed.
    await expect.poll(() => app.window.evaluate(() => globalThis.browserTestViewOpenFailures), { message: "The page never asked for its view." }).toBe(0);
    await expect(tabOf(app, instance)).toBeVisible();
    await openAsync(app, docs, "/two", "Two");
    await tabOf(app, instance).click();

    await expect(app.window.locator(STATE_HEADING)).toHaveText(AppBrowser.saying("can't show pages here"));
    await expect(app.window.locator(STATE_ACTION)).toHaveCount(0);
    // The other page's view hides once its tab no longer shows, which can come a moment after the first tab's pane does.
    await expect.poll(() => shownViewsAsync(app.window), { message: "A view is still shown over the page with no view." }).toEqual([]);
    expect([await app.viewPages.listAsync(), docs.pagePaths], "The page with no view loaded, or asked its site.").toEqual([[new ViewPage(docs.url("/two"), "Two")], ["/two"]]);
  });

  test("shows a crashed page, with no view, and its Reload opens the page again", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One") });
    await app.allowLocalSitesAsync([docs.origin]);
    await openAsync(app, docs, "/", "One");

    await app.viewPages.crashAtAsync(docs.url("/"));

    await expect(app.window.locator(STATE_HEADING)).toHaveText("This page stopped working");
    expect(await shownViewsAsync(app.window), "The crashed page's view is still shown.").toEqual([]);
    await app.window.locator(STATE_ACTION).filter({ hasText: "Reload" }).click();
    await expect(app.window.locator(STATE_HEADING)).toBeHidden();
    await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url("/"), "One")]);
    await expectFollowedAsync(app, [docs.url("/")], "after the reload");
    expect(docs.requests.map(t => t.path).filter(t => t === "/"), "The reload didn't ask for the page again.").toEqual(["/", "/"]);
  });
});
