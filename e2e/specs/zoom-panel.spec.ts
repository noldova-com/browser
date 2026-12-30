/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const VIEW = ".nol-browser-page-view";
// How long the panel stays after the last step, in milliseconds.
const STAY = 2_000;
const MODIFIER = process.platform === "darwin" ? "meta" : "control";
const PAGE = "<!doctype html><title>Docs</title><body style=\"margin:0;height:600px\"><p>Docs</p><script>window.keys = \"\"; addEventListener(\"keydown\", t => { window.keys += t.key; });</script>";

// The end the person's steps reach, from 100% in Noldova Desktop's steps.
class ZoomEnd {
  public readonly zoom: string;
  public readonly key: string;
  public readonly isUp: boolean;
  public readonly steps: number;
  public readonly button: string;

  public constructor(zoom: string, key: string, isUp: boolean, steps: number, button: string) {
    this.zoom = zoom;
    this.key = key;
    this.isUp = isUp;
    this.steps = steps;
    this.button = button;
  }
}

const ENDS: readonly ZoomEnd[] = [new ZoomEnd("500%", "=", true, 9, "Zoom in"), new ZoomEnd("25%", "-", false, 7, "Zoom out")];

function panel(app: TestApp): Locator {
  return app.window.getByRole("group", { name: "Zoom", exact: true });
}

function focused(app: TestApp): Promise<string> {
  return app.window.evaluate(() => document.activeElement?.tagName.toLowerCase() ?? "");
}

async function openAsync(app: TestApp, servers: FixtureServers): Promise<FixtureServer> {
  const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
  await app.allowLocalSitesAsync([docs.origin]);
  await app.openPageAsync(docs.url("/"));
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the docs page." }).toEqual([new ViewPage(docs.url("/"), "Docs")]);
  await app.window.locator(VIEW).filter({ visible: true }).click();
  await expect.poll(() => focused(app), { message: "A click in the page didn't focus its view." }).toBe("webview");
  // The engine keeps keys from a page until its first contentful paint (Noldova Desktop's documents/WEB-VIEWS.md, "Keys from a view").
  await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "String(performance.getEntriesByName(\"first-contentful-paint\").length)"),
    { message: "The page never painted its content." }).toBe("1");
  return docs;
}

// Keeps the panel from going by itself, so only what the test does next can close it, however long the test takes between two steps.
async function keepPanelAsync(app: TestApp): Promise<void> {
  await app.window.evaluate(time => {
    const start = window.setTimeout.bind(window);
    Object.assign(window, { setTimeout: (run: () => void, delay?: number) => delay === time ? 0 : start(run, delay) });
  }, STAY);
}

test.describe("the zoom panel", () => {
  test("shows the zoom from the person's keys over the page, whose focus and keys it leaves alone, also as a button is pressed, and goes by itself", async ({ app, servers }) => {
    const docs = await openAsync(app, servers);

    await app.viewPages.pressAtAsync(docs.url("/"), "=", [MODIFIER]);
    await expect(panel(app), "The panel didn't show the zoom.").toContainText("110%");
    await app.viewPages.pressAtAsync(docs.url("/"), "=", [MODIFIER]);
    await expect(panel(app), "The panel didn't follow the next step.").toContainText("125%");
    await panel(app).getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect(panel(app), "Zoom in on the panel didn't zoom the page.").toContainText("150%");
    await expect.poll(() => focused(app), { message: "The panel kept the focus from the page." }).toBe("webview");
    await app.window.keyboard.press("t");
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "window.keys"), { message: "A key typed after a press on the panel never reached the page." }).toContain("t");

    await app.window.mouse.move(1, 1);
    await expect(panel(app), "The panel stayed after the last step.").toBeHidden();
  });

  test("comes under a mouse that rests, zooms on by the wheel there, changes nothing without the modifier, and goes by itself", async ({ app, servers }) => {
    const docs = await openAsync(app, servers);
    await app.viewPages.pressAtAsync(docs.url("/"), "=", [MODIFIER]);
    await expect(panel(app), "The panel didn't show the zoom.").toContainText("110%");
    const box = await panel(app).boundingBox();
    await expect(panel(app), "The panel stayed after the last step.").toBeHidden();
    await app.window.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);

    await app.viewPages.pressAtAsync(docs.url("/"), "=", [MODIFIER]);
    await expect(panel(app), "The panel didn't show the next zoom.").toContainText("125%");
    await app.window.mouse.wheel(0, -100);
    const key = process.platform === "darwin" ? "Meta" : "Control";
    await app.window.keyboard.down(key);
    await app.window.mouse.wheel(0, -100);
    await expect(panel(app), "The wheel over the panel didn't zoom the page.").toContainText("150%");
    await app.window.keyboard.up(key);

    await expect(panel(app), "The panel stayed under a mouse that rests.").toBeHidden();
  });

  for (const end of ENDS)
    test(`shows again at ${end.zoom} for one more step by the key and by the wheel, with ${end.button} unavailable`, async ({ app, servers }) => {
      const docs = await openAsync(app, servers);
      await keepPanelAsync(app);
      const closeAsync = async (): Promise<void> => {
        await app.viewPages.pressAtAsync(docs.url("/"), "Escape", []);
        await expect(panel(app), "Escape in the page didn't close the panel.").toBeHidden();
      };
      for (let step: number = 0; step < end.steps; step++)
        await app.viewPages.pressAtAsync(docs.url("/"), end.key, [MODIFIER]);
      await expect(panel(app), "The page's zoom never reached its end.").toContainText(end.zoom);
      await closeAsync();

      await app.viewPages.pressAtAsync(docs.url("/"), end.key, [MODIFIER]);
      await expect(panel(app), "One more key press at the end didn't show the panel.").toBeVisible();
      await expect(panel(app)).toContainText(end.zoom);
      await expect(panel(app).getByRole("button", { name: end.button, exact: true })).toBeDisabled();
      await closeAsync();

      const key = process.platform === "darwin" ? "Meta" : "Control";
      await app.viewPages.holdKeyAtAsync(docs.url("/"), key, true);
      if (process.platform === "darwin")
        await expect.poll(() => app.viewPages.hearsWheelAtAsync(docs.url("/")), { message: "Noldova Desktop never listened to the wheel over the page while Cmd was down." }).toBe(true);
      await app.viewPages.turnWheelAtAsync(docs.url("/"), end.isUp, [MODIFIER]);
      await expect(panel(app), "One more turn of the wheel at the end didn't show the panel.").toBeVisible();
      await expect(panel(app)).toContainText(end.zoom);
      await app.viewPages.holdKeyAtAsync(docs.url("/"), key, false);
    });

  test("closes at once from a click and from Escape in the page", async ({ app, servers }) => {
    const docs = await openAsync(app, servers);
    await keepPanelAsync(app);
    const shownAsync = async (zoom: string): Promise<void> => {
      await app.viewPages.pressAtAsync(docs.url("/"), "=", [MODIFIER]);
      await expect(panel(app), "The panel didn't show the zoom.").toContainText(zoom);
    };

    await shownAsync("110%");
    await app.viewPages.pressAtAsync(docs.url("/"), "Escape", []);
    await expect(panel(app), "Escape in the page didn't close the panel.").toBeHidden();
    await shownAsync("125%");
    await app.window.locator(VIEW).filter({ visible: true }).click({ position: { x: 20, y: 200 } });
    await expect(panel(app), "A click in the page didn't close the panel.").toBeHidden();
  });
});
