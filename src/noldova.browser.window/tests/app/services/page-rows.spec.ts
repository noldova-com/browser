/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { type CommandContribution, LinkPlace } from "@noldova/desktop.window";
import { describe, expect, it, vi } from "vitest";

import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { BrowserWindowPart } from "../../../src/app/services/browser-window-part.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const PAGE = "https://garden.example.com/";
const LINK = "https://garden.example.com/shade";
const PICTURE = "https://garden.example.com/hills.png";

// A page of the person's own with its view, and the rows its menu gets.
class MenuPage {
  public readonly context: WindowContext;
  public readonly pages: Pages;
  public readonly tab: PaneTab;
  public readonly view: string;

  private constructor(context: WindowContext, tab: PaneTab, view: string) {
    this.context = context;
    this.pages = Pages.of(context);
    this.tab = tab;
    this.view = view;
  }

  public static async openAsync(isBrowserApp: boolean = false, profile: string = "links"): Promise<MenuPage> {
    const context: WindowContext = new WindowContext();
    context.answer("isBrowserApp", isBrowserApp);
    await new BrowserWindowPart().activateAsync(context);
    // A window of a browser app starts with a tab of its own.
    if (isBrowserApp)
      await vi.waitFor(() => expect(context.opened).toHaveLength(1));
    const pages: Pages = Pages.of(context);
    const tab: PaneTab | null = await pages.showAsync(pages.open(profile, PAGE));
    const view = context.views.views.at(-1);
    if (Object.isNull(tab) || Object.isUndefined(view))
      throw new MissingPartError("page's view");
    const page: MenuPage = new MenuPage(context, tab, view.id);
    view.mount(document.createElement("div"));
    page.show(false, false);
    return page;
  }

  public show(canGoBack: boolean, canGoForward: boolean): void {
    const view = this.context.views.views.at(-1);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view");
    view.emit(new ViewStateEvent(PAGE, "Garden", false, canGoBack, canGoForward));
  }

  public command(name: string): CommandContribution {
    const command: CommandContribution | undefined = this.context.commands.find(t => t.name === name);
    if (Object.isUndefined(command))
      throw new MissingPartError(name);
    return command;
  }

  public rows(place: JsonObject): readonly string[] {
    return [...this.context.menuGroups.values()].flatMap(t => t({ view: this.view, page: PAGE, isEditable: false, ...place }))
      .filter(t => this.command(t.command).isEnabled(t.commandArguments)).map(t => t.label ?? this.command(t.command).title);
  }

  public async pressAsync(group: string, index: number, place: JsonObject): Promise<void> {
    const row = this.context.menuGroups.get(group)?.({ view: this.view, page: PAGE, isEditable: false, ...place })[index];
    if (Object.isUndefined(row))
      throw new MissingPartError(`row ${index} of ${group}`);
    expect(await this.command(row.command).runAsync(row.commandArguments)).toEqual(group === "browser.pageSearch" ? expect.any(String) : null);
  }
}

describe("PageRows", () => {
  it("fills the groups that the module declares in a page's menu", async () => {
    expect([...(await MenuPage.openAsync()).context.menuGroups.keys()]).toEqual(["browser.pageLink", "browser.pagePicture", "browser.pageSearch", "browser.pageGo"]);
  });

  it("offers each part of a place its own rows, and those of the page only away from all of them", async () => {
    const page: MenuPage = await MenuPage.openAsync();
    page.show(true, true);

    expect(page.rows({})).toEqual(["Back", "Forward", "Reload", "Find on page"]);
    expect(page.rows({ media: "Canvas" })).toEqual(["Back", "Forward", "Reload", "Find on page"]);
    expect(page.rows({ link: LINK })).toEqual(["Open in a new tab", "Open in external browser"]);
    expect(page.rows({ media: "Image", mediaAddress: PICTURE })).toEqual(["Open picture in a new tab"]);
    expect(page.rows({ media: "Video", mediaAddress: PICTURE })).toEqual([]);
    expect(page.rows({ link: LINK, media: "Image", mediaAddress: PICTURE, selection: "hills" }))
      .toEqual(["Open in a new tab", "Open in external browser", "Open picture in a new tab", "Search the web for “hills”"]);
    expect(page.rows({ isEditable: true })).toEqual([]);
    expect(page.rows({ view: 4 })).toEqual([]);
  });

  it("offers no other browser in an app that is a browser itself", async () => {
    const page: MenuPage = await MenuPage.openAsync(true);

    expect(page.rows({ link: LINK })).toEqual(["Open in a new tab"]);
    expect(page.context.commands.some(t => t.name === "browser.openOutside")).toBe(false);
  });

  it("leaves out what can't be done: no history, no page, an address that isn't a website's, or a view that isn't one of its pages", async () => {
    const page: MenuPage = await MenuPage.openAsync();
    page.show(true, false);

    expect(page.rows({})).toEqual(["Back", "Reload", "Find on page"]);
    expect([page.rows({ link: "mailto:rose@example.com" }), page.rows({ link: "no address" }), page.rows({ media: "Image", mediaAddress: "data:image/png,x" }), page.rows({ media: "Image" })]).toEqual([[], [], [], []]);
    expect([page.rows({ view: "view-9" }), page.rows({ view: "view-9", link: LINK }), page.rows({ view: "view-9", selection: "hills" }), page.rows({ view: 4, link: LINK })]).toEqual([[], [], [], []]);
    expect([page.command("browser.reload").isApplicable({}), page.command("browser.reload").isApplicable(null), page.command("browser.reload").isApplicable({ view: page.view })]).toEqual([false, false, true]);
    expect([await page.command("browser.openInTab").runAsync({ view: page.view }), await page.command("browser.openInTab").runAsync({ view: page.view, url: "file:///etc" }), page.context.opened.length]).toEqual([null, null, 1]);
  });

  for (const profile of ["links", "chat-1"]) {
    it(`opens a link and a picture of a ${profile} page behind it, and adds the link's site to those an agent may open but never the picture's`, async () => {
      const page: MenuPage = await MenuPage.openAsync(false, profile);

      await page.pressAsync("browser.pagePicture", 0, { media: "Image", mediaAddress: PICTURE });
      await vi.waitFor(() => expect(page.context.opened).toHaveLength(2));
      const joined: readonly unknown[] = page.context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress);
      await page.pressAsync("browser.pageLink", 0, { link: LINK });
      await vi.waitFor(() => expect(page.context.opened).toHaveLength(3));

      expect(joined).toEqual([]);
      expect(page.context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress).map(t => t.parameters)).toEqual([expect.objectContaining({ profileKey: profile, url: LINK, isPressed: true })]);
      expect(page.context.opened.slice(1).map(t => [t.title, t.activate])).toEqual([[PICTURE, false], [LINK, false]]);
    });
  }

  it("asks the runtime part before it opens a link's or a picture's tab from the person's own, and passes a link to the other browser", async () => {
    const page: MenuPage = await MenuPage.openAsync();

    await page.pressAsync("browser.pageLink", 0, { link: LINK });
    await page.pressAsync("browser.pagePicture", 0, { media: "Image", mediaAddress: PICTURE });
    await page.pressAsync("browser.pageLink", 1, { link: LINK });
    await vi.waitFor(() => expect(page.context.opened).toHaveLength(3));

    expect(page.context.requests.filter(t => t.method === BrowserMethods.openFromPage)).toHaveLength(2);
    expect([page.context.links, page.context.linkPlaces]).toEqual([[LINK], [LinkPlace.System]]);
  });

  it("opens no address on this computer or its network from a page's link in a browser, and the tab says so", async () => {
    const page: MenuPage = await MenuPage.openAsync(true);

    await page.pressAsync("browser.pageLink", 0, { link: "http://192.168.1.20/setup" });
    await vi.waitFor(() => expect(page.tab.controller.status.refusedAddress).toBe("LocalFromPage"));

    expect([page.tab.controller.status.refusedTarget, page.context.opened.map(t => t.title)]).toEqual(["http://192.168.1.20", ["New tab", PAGE]]);
  });

  it("opens no picture from this computer or its network in a browser, and the tab says so", async () => {
    const page: MenuPage = await MenuPage.openAsync(true);

    await page.pressAsync("browser.pagePicture", 0, { media: "Image", mediaAddress: "http://192.168.1.20/camera.png" });

    expect([page.tab.controller.status.refusedAddress, page.context.opened.map(t => t.title)]).toEqual(["LocalFromPage", ["New tab", PAGE]]);
  });

  it("opens nothing for a tab that was let go", async () => {
    const page: MenuPage = await MenuPage.openAsync();
    page.pages.release(page.tab);

    page.pages.openPressed(page.tab, LINK);
    page.pages.openPicture(page.tab, PICTURE);

    expect([page.rows({ link: LINK }), page.context.opened.length]).toEqual([[], 1]);
  });

  it("goes back, forward and loads again on the page, and asks its page for the find bar", async () => {
    const page: MenuPage = await MenuPage.openAsync();
    page.show(true, true);
    const back = vi.spyOn(page.tab.controller, "goBackAsync").mockResolvedValue(await page.tab.controller.stopAsync());
    const forward = vi.spyOn(page.tab.controller, "goForwardAsync").mockResolvedValue(await page.tab.controller.stopAsync());
    const reload = vi.spyOn(page.tab.controller, "reloadAsync").mockResolvedValue(await page.tab.controller.stopAsync());

    for (const index of [0, 1, 2, 3])
      await page.pressAsync("browser.pageGo", index, {});

    expect([back.mock.calls.length, forward.mock.calls.length, reload.mock.calls.length, page.tab.isFindAsked()]).toEqual([1, 1, 1, true]);
  });

  it("searches for the selected text in a new tab, and names it on one line, cut and without characters that don't show", async () => {
    const page: MenuPage = await MenuPage.openAsync();

    expect(page.rows({ selection: " Roses\n like \u202Ethe\u2028 sun\u0007 " })).toEqual(["Search the web for “Roses like the sun”"]);
    expect(page.rows({ selection: "Roses like the morning sun and water" })).toEqual(["Search the web for “Roses like the morning sun and w…”"]);
    expect(page.rows({ selection: "🌹".repeat(33) })).toEqual([`Search the web for “${"🌹".repeat(32)}…”`]);
    expect([page.rows({ selection: "a".repeat(501) }), page.rows({ selection: "\n" }), page.rows({ selection: "\u202E" })]).toEqual([[], [], []]);
    expect(page.rows({ selection: "Roses", isEditable: true })).toEqual(["Search the web for “Roses”"]);
    await page.pressAsync("browser.pageSearch", 0, { selection: "Roses\nlike sun" });

    expect(page.context.requests.filter(t => t.method === BrowserMethods.openSearch).map(t => t.parameters)).toEqual([expect.objectContaining({ text: "Roses like sun" })]);
  });

  for (const profile of ["links", "chat-1"]) {
    it(`offers no search while an agent uses a tab of ${profile}, also between two of its calls, and offers it again once the agent is done`, async () => {
      const page: MenuPage = await MenuPage.openAsync(false, profile);
      const activity: JsonObject = { instance: page.tab.id, activity: "call-1", agentName: "Scout", action: "Reading", box: null, point: null, refusal: null, isHandedOver: false };
      const rows = (): readonly string[] => page.rows({ selection: "Roses" });
      const before: readonly string[] = rows();
      const seen: (readonly string[])[] = [];
      for (const state of ["Acting", "Idle", "Ended"]) {
        page.context.emit(BrowserEvents.pageActivity, { ...activity, state });
        seen.push(rows());
      }

      expect([before, ...seen]).toEqual([["Search the web for “Roses”"], [], [], ["Search the web for “Roses”"]]);
    });
  }
});
