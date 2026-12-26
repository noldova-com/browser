/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";

type Button = "back" | "forward";

const FIELD = "input.nol-browser-toolbar-field";
const IS_MAC = process.platform === "darwin";
const BACK_KEY = IS_MAC ? "Meta+BracketLeft" : "Alt+ArrowLeft";
const FORWARD_KEY = IS_MAC ? "Meta+BracketRight" : "Alt+ArrowRight";
const PAGE = (title: string): string => `<!doctype html><title>${title}</title><body style="margin:0;height:600px"><p>${title}</p>`
  + "<script>addEventListener(\"mousemove\", () => { window.hears = true; });</script>";
const PAGES = { "/one": PAGE("One"), "/two": PAGE("Two"), "/three": PAGE("Three") };

// Opens One and goes on to Two and Three by the address field.
async function openAsync(app: TestApp, docs: FixtureServer): Promise<void> {
  await app.allowLocalSitesAsync([docs.origin]);
  await app.openPageAsync(docs.url("/one"));
  await expectShownAsync(app, docs, "/one");
  for (const path of ["/two", "/three"]) {
    await app.window.locator(FIELD).filter({ visible: true }).fill(docs.url(path));
    await EntryKey.pressAsync(app.window);
    await expectShownAsync(app, docs, path);
  }
}

// Waits until the view shows the page and the engine gives it the mouse, which it does only once the page painted.
async function expectShownAsync(app: TestApp, docs: FixtureServer, path: string): Promise<void> {
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.url), { message: `The view never showed ${path}.` }).toEqual([docs.url(path)]);
  await expect.poll(async () => {
    await app.viewPages.hoverAtAsync(docs.url(path));
    return app.viewPages.runAtAsync(docs.url(path), "String(window.hears === true)");
  }, { message: `${path} never got the mouse.` }).toBe("true");
}

async function pressInToolbarAsync(app: TestApp, button: Button): Promise<void> {
  const box = await app.window.locator("nol-browser-toolbar").filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's toolbar has no box.");
  const session = await app.window.context().newCDPSession(app.window);
  try {
    for (const type of ["mousePressed", "mouseReleased"] as const)
      await session.send("Input.dispatchMouseEvent", { type, x: box.x + 10, y: box.y + box.height / 2, button, clickCount: 1 });
  }
  finally {
    await session.detach();
  }
}

test.describe("the mouse's side buttons and the keys for back and forward", () => {
  test("a side button over the page or its toolbar moves one page back or forward, and nowhere at the end of the history", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", PAGES);
    await openAsync(app, docs);

    await app.viewPages.pressSideButtonAtAsync(docs.url("/three"), "forward");
    await app.viewPages.pressSideButtonAtAsync(docs.url("/three"), "back");
    await expectShownAsync(app, docs, "/two");
    await pressInToolbarAsync(app, "back");
    await expectShownAsync(app, docs, "/one");
    await app.viewPages.pressSideButtonAtAsync(docs.url("/one"), "back");
    await app.viewPages.pressSideButtonAtAsync(docs.url("/one"), "forward");
    await expectShownAsync(app, docs, "/two");
    await pressInToolbarAsync(app, "forward");
    await expectShownAsync(app, docs, "/three");
  });

  test("the system's keys move the page from it and from its toolbar, and in the address field only on a Mac, where they mean nothing for text", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", PAGES);
    await openAsync(app, docs);
    const reload = app.window.getByRole("button", { name: "Reload", exact: true }).filter({ visible: true });
    const field = app.window.locator(FIELD).filter({ visible: true });

    await reload.focus();
    await app.window.keyboard.press(BACK_KEY);
    await expectShownAsync(app, docs, "/two");
    await field.focus();
    await app.window.keyboard.press(BACK_KEY);
    if (IS_MAC) {
      await expectShownAsync(app, docs, "/one");
      await app.window.keyboard.press(FORWARD_KEY);
      await expectShownAsync(app, docs, "/two");
    }
    await reload.focus();
    await app.window.keyboard.press(FORWARD_KEY);
    await expectShownAsync(app, docs, "/three");
    await app.viewPages.pressAtAsync(docs.url("/three"), IS_MAC ? "[" : "Left", [IS_MAC ? "meta" : "alt"]);
    await expectShownAsync(app, docs, "/two");
  });
});
