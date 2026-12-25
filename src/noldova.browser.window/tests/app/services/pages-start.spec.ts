/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Pages' first tab and zoom", () => {
  const ZOOM: string = "browser.pageZoom";
  let context: WindowContext;
  let pages: Pages;

  async function openAsync(profileKey: string): Promise<PaneTab> {
    const tab: PaneTab | null = await pages.showAsync(pages.open(profileKey, null));
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    return tab;
  }

  function setZoom(percent: string): void {
    context.settings.set(ZOOM, percent);
    context.raiseSettingChanged(ZOOM, percent, null, true);
  }

  beforeEach(() => {
    context = new WindowContext();
    pages = new Pages(context);
  });

  it("opens a new tab of the person's own once the person closed the last one", async () => {
    context.settings.set("browser.lastTab", "NewTab");
    const tab: PaneTab = await openAsync("links");

    context.closeByPerson(tab.id);

    await vi.waitFor(() => expect(context.opened.map(t => t.title)).toEqual(["New tab", "New tab"]));
    const next: PaneTab | null = await pages.showAsync(context.opened[1]?.instance ?? "");
    expect(!Object.isNull(next) && pages.isOwn(next)).toBe(true);
  });

  it("opens a page at the zoom from Settings, and changes the open ones the person didn't zoom as it changes", async () => {
    context.settings.set(ZOOM, "125");
    const [own, chat, zoomed] = [await openAsync("links"), await openAsync("workspace-1"), await openAsync("links")];
    await vi.waitFor(() => expect([own, chat, zoomed].map(t => t.controller.zoom)).toEqual([1.25, 1.25, 1.25]));
    const chosen: number = await zoomed.controller.zoomInAsync();

    setZoom("90");
    await vi.waitFor(() => expect([own, chat, zoomed].map(t => t.controller.zoom)).toEqual([0.9, 0.9, chosen]));
    pages.close();
    setZoom("150");

    expect([own.controller.defaultZoom, context.logs]).toEqual([0.9, []]);
  });

  it("logs a zoom that a page didn't take", async () => {
    const tab: PaneTab = await openAsync("links");
    context.views.views.find(t => t === tab.view)?.failNextCall(new Error("gone"));

    setZoom("150");

    await vi.waitFor(() => expect(context.logs).toEqual(["The zoom of pages in Settings wasn't applied to an open page: Error."]));
  });
});
