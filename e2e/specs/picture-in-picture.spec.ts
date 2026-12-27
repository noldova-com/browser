/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";

const VIEW = ".nol-browser-page-view";
const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const MENU = ".cdk-overlay-container nol-menu";
const ROW = "Picture in picture";
const FILM = "<!doctype html><title>Film</title><body style=\"margin:0\"><script>"
  + "const canvas = document.createElement(\"canvas\"); const paint = canvas.getContext(\"2d\"); setInterval(() => paint.fillRect(0, 0, 300, 150), 50);"
  + "const video = document.createElement(\"video\"); video.muted = true; video.srcObject = canvas.captureStream();"
  + "let isDrawn = false; video.requestVideoFrameCallback(() => { isDrawn = true; });"
  + "video.style = \"position:absolute;left:0;top:0;width:400px;height:240px\"; document.body.append(video); video.play();"
  + "</script></body>";
const IS_PLAYING = "isDrawn && !video.paused";
const IS_OUT = "document.pictureInPictureElement !== null && !video.paused";

class ViewBox {
  public readonly x: number;
  public readonly y: number;

  public constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }
}

async function viewBoxAsync(app: TestApp): Promise<ViewBox> {
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  return new ViewBox(box.x, box.y);
}

async function showsAsync(app: TestApp, url: string): Promise<void> {
  await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true })).toHaveAttribute("aria-label", url);
}

// Points at the middle of the button's place at the top of the video until the page's video is in the small window, since a press counts only once the button shows.
async function moveOutByButtonAsync(app: TestApp, url: string): Promise<void> {
  const box = await viewBoxAsync(app);
  await expect(async () => {
    await app.window.mouse.move(box.x + 60, box.y + 150);
    await app.window.mouse.move(box.x + 200, box.y + 28);
    expect(await app.viewPages.runAtAsync(url, "document.querySelector(\"[popover]\") !== null")).toBe("true");
    await app.window.mouse.down();
    await app.window.mouse.up();
    await expect.poll(() => app.viewPages.runAtAsync(url, IS_OUT), { timeout: 2_000 }).toBe("true");
  }).toPass();
}

// The video's own menu, and not the page's, is the one with Pause.
async function openVideoMenuAsync(app: TestApp): Promise<void> {
  const box = await viewBoxAsync(app);
  await app.window.mouse.click(box.x + 60, box.y + 150, { button: "right" });
  await expect(app.window.locator(MENU).getByRole("menuitem", { name: "Pause", exact: true })).toBeVisible();
}

test("a press on a playing video's button moves it into the small window, where it plays on behind another tab, and its menu offers the same until then", async ({ app, servers }) => {
  const films = await servers.startAsync("films.localhost", { "/": FILM, "/notes": "<!doctype html><title>Notes</title>" });
  await app.allowLocalSitesAsync([films.origin]);
  await app.openPageAsync(films.url("/"));
  await expect.poll(async () => (await app.viewPages.listAsync()).some(t => t.title === "Film")).toBe(true);
  await expect.poll(() => app.viewPages.runAtAsync(films.url("/"), IS_PLAYING)).toBe("true");

  await openVideoMenuAsync(app);
  await expect(app.window.getByRole("menuitem", { name: ROW, exact: true })).toHaveCount(1);
  await app.window.keyboard.press("Escape");
  await expect(app.window.locator(MENU)).toHaveCount(0);
  await moveOutByButtonAsync(app, films.url("/"));
  await app.openPageAsync(films.url("/notes"));

  await expect(app.window.getByRole("tab", { name: "Notes", exact: true })).toHaveAttribute("aria-selected", "true");
  await showsAsync(app, films.url("/notes"));
  expect(await app.viewPages.runAtAsync(films.url("/"), IS_OUT)).toBe("true");
  await app.window.getByRole("tab", { name: "Film", exact: true }).click();
  await showsAsync(app, films.url("/"));
  await openVideoMenuAsync(app);
  await expect(app.window.getByRole("menuitem", { name: ROW, exact: true })).toHaveCount(0);
});
