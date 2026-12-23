/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Pages' downloads", () => {
  const SETTING: string = "browser.askWhereToSave";
  let context: WindowContext;
  let pages: Pages;

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  async function showAsync(instance: string): Promise<PaneTab> {
    const tab: PaneTab | null = await pages.showAsync(instance);
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    viewOf(tab).mount(document.createElement("div"));
    return tab;
  }

  function openAsync(profileKey: string, url: string | null = null): Promise<PaneTab> {
    return showAsync(pages.open(profileKey, url));
  }

  function choose(isAsking: boolean): void {
    context.settings.set(SETTING, isAsking);
    context.raiseSettingChanged(SETTING, isAsking, null, true);
  }

  beforeEach(() => {
    context = new WindowContext();
    pages = new Pages(context);
  });

  it("lets only the person's own tabs download, which wait without a press and until the runtime part decided, and says nothing of it for a chat's page", async () => {
    await openAsync("links");
    context.settings.set(SETTING, true);
    await openAsync("links");
    await openAsync("workspace-1");

    expect(context.views.options).toEqual([
      { name: expect.any(String), downloads: "ToDownloads", downloadsWait: true, downloadsNeedPermit: true },
      { name: expect.any(String), downloads: "Ask", downloadsWait: true, downloadsNeedPermit: true },
      { name: expect.any(String) }
    ]);
  });

  it("changes what the person's open tabs do as the setting changes, and leaves a chat's page and a closed part alone", async () => {
    const [own, chat]: readonly PaneTab[] = [await openAsync("links"), await openAsync("workspace-1")];

    choose(true);
    choose(false);
    pages.close();
    choose(true);

    expect([viewOf(own as PaneTab).downloadChoices, viewOf(chat as PaneTab).downloadChoices]).toEqual([["Ask", "ToDownloads"], []]);
  });

  it("takes a setting that changed while the tab's view opened", async () => {
    const release: () => void = context.views.holdNextOpen();
    const opening: Promise<PaneTab> = openAsync("links");
    choose(true);
    release();

    expect(viewOf(await opening).downloadChoices).toEqual(["Ask"]);
  });

  it("logs a tab that doesn't take the setting", async () => {
    viewOf(await openAsync("links")).downloadChoiceFailure = new TypeError("The view closed.");

    choose(true);

    await vi.waitFor(() => expect(context.logs).toEqual(["A tab still saves files as the setting said before: TypeError."]));
  });

  it("counts an address the person typed as their press, and neither the address its tab opened with nor a reload", async () => {
    const tab: PaneTab = await openAsync("links", "https://docs.example.com/");
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain("navigate https://docs.example.com/"));
    await tab.controller.reloadAsync();
    const before: readonly string[] = [...viewOf(tab).asked];

    await pages.goToAsync(tab, "https://files.example.com/report.pdf");

    expect([before, viewOf(tab).asked]).toEqual([[], ["https://files.example.com/report.pdf"]]);
  });

  it("counts the first load of a tab from the person's press on a link, once, and not that of a tab a script opened", async () => {
    const tab: PaneTab = await openAsync("links");
    const counted: (readonly string[])[] = [];
    for (const isFromLink of [true, false]) {
      const before: number = context.opened.length;
      viewOf(tab).emit(new ViewNewWindowEvent("https://files.example.com/report.pdf", true, null, false, true, isFromLink));
      await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
      const opened: PaneTab = await showAsync(context.opened.at(-1)?.instance ?? "");
      await vi.waitFor(() => expect(viewOf(opened).calls).toContain("navigate https://files.example.com/report.pdf"));
      counted.push(viewOf(opened).asked);
    }

    expect(counted).toEqual([["https://files.example.com/report.pdf"], []]);
  });

  it("counts no press for a tab the start restored", async () => {
    const instance: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const url: string = "https://files.example.com/report.pdf";
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance: PageRequest.fromJson(parameters).instance, profileKey: "links", url } }) : declared(method, parameters);

    const tab: PaneTab = await showAsync(instance);
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain(`navigate ${url}`));

    expect(viewOf(tab).asked).toEqual([]);
  });
});
