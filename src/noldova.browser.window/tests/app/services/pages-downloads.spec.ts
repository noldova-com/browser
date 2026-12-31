/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
import { WebViewDownloadState } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { DownloadValues } from "../../fixtures/download-values.fixture.ts";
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
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress
      ? Promise.resolve({ kind: "Allowed", origin: "https://files.example.com" }) : answer(method, parameters);
    pages = new Pages(context);
  });

  it("lets only the person's own tabs download, which wait without a press and until the runtime part decided, and says nothing of it for a chat's page", async () => {
    await openAsync("links");
    context.settings.set(SETTING, true);
    await openAsync("links");
    await openAsync("workspace-1");

    expect(context.views.options).toEqual([
      { name: expect.any(String), keepsFormText: true, developerTools: true, downloads: "ToDownloads", downloadsWait: true, downloadsNeedPermit: true, sessionKey: "page", startsFresh: false },
      { name: expect.any(String), keepsFormText: true, developerTools: true, downloads: "Ask", downloadsWait: true, downloadsNeedPermit: true, sessionKey: "page", startsFresh: false },
      { name: expect.any(String), keepsFormText: true, developerTools: true }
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

  async function openFromLinkAsync(from: PaneTab): Promise<PaneTab> {
    const before: number = context.opened.length;
    viewOf(from).emit(new ViewNewWindowEvent("https://files.example.com/report.pdf", true, null, false, true, true));
    await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
    const tab: PaneTab = await showAsync(context.opened.at(-1)?.instance ?? "");
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain("navigate https://files.example.com/report.pdf"));
    return tab;
  }

  function raise(tab: PaneTab, state: WebViewDownloadState): void {
    context.webViews.raiseDownload(DownloadValues.of(state, `of ${tab.id}`, "report.pdf", viewOf(tab).id));
  }

  // A load that turns into a file leaves the view where it was.
  function endLoad(tab: PaneTab): void {
    viewOf(tab).emit(new ViewStateEvent("about:blank", "", false, false, false));
  }

  it("closes a tab whose link was a file once its load has ended, names the page the link was on, and shows its download on", async () => {
    context.views.script("https://files.example.com/report.pdf", { kind: "pending" });
    const from: PaneTab = await openAsync("links", "https://docs.example.com/");
    await vi.waitFor(() => expect(from.controller.status.url).toBe("https://docs.example.com/"));
    const tab: PaneTab = await openFromLinkAsync(from);

    raise(tab, WebViewDownloadState.Progressing);
    const early: readonly string[] = [...context.closed];
    endLoad(tab);

    expect([early, context.closed, pages.isShown(tab), pages.downloads.rows().map(t => [t.state, t.page])]).toEqual([[], [tab.id], false, [["Progressing", "https://docs.example.com/"]]]);
  });

  it.each([BrowserMethods.allowTypedAddress, BrowserMethods.openFromPage])("names the page the link was pressed on, for the download and on the new tab, when the tab goes on while %s waits", async method => {
    context.views.script("https://files.example.com/report.pdf", { kind: "pending" });
    const from: PaneTab = await openAsync("links");
    viewOf(from).emit(new ViewStateEvent("https://docs.example.com/", "Docs", false, false, false));
    const waiting: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = async (asked, parameters) => {
      if (asked === method)
        await waiting.promise;
      return await declared(asked, parameters);
    };
    const opening: Promise<PaneTab> = openFromLinkAsync(from);
    await vi.waitFor(() => expect(context.requests.some(t => t.method === method)).toBe(true));
    viewOf(from).emit(new ViewStateEvent("https://news.example.com/", "News", false, true, false));
    waiting.resolve();
    const tab: PaneTab = await opening;
    raise(tab, WebViewDownloadState.Progressing);

    expect([from.controller.status.url, pages.downloads.rows().map(t => t.page), context.opened.at(-1)?.marker?.label])
      .toEqual(["https://news.example.com/", ["https://docs.example.com/"], "Opened from Docs"]);
  });

  it.each([
    ["the person typed in its address field", (tab: PaneTab): void => pages.keepFileTab(tab.id)],
    ["it showed a page", (tab: PaneTab): void => viewOf(tab).emit(new ViewStateEvent("https://files.example.com/", "Files", false, false, false))]
  ])("keeps a tab whose link was a file when %s", async (_name, change) => {
    context.views.script("https://files.example.com/report.pdf", { kind: "pending" });
    const tab: PaneTab = await openFromLinkAsync(await openAsync("links"));

    change(tab);
    raise(tab, WebViewDownloadState.Progressing);
    endLoad(tab);

    expect([context.closed, pages.isShown(tab)]).toEqual([[], true]);
  });

  it("keeps the tab while its download waits, or while the save dialog may be open, and closes it after", async () => {
    context.views.script("https://files.example.com/report.pdf", { kind: "pending" });
    const from: PaneTab = await openAsync("links");
    const waiting: PaneTab = await openFromLinkAsync(from);
    endLoad(waiting);
    raise(waiting, WebViewDownloadState.Waiting);
    const held: readonly string[] = [...context.closed];
    raise(waiting, WebViewDownloadState.Progressing);
    const allowed: readonly string[] = [...context.closed];
    choose(true);
    const asking: PaneTab = await openFromLinkAsync(from);
    endLoad(asking);
    raise(asking, WebViewDownloadState.Progressing);
    const open: readonly string[] = [...context.closed];
    raise(asking, WebViewDownloadState.Completed);

    expect([held, allowed, open, context.closed]).toEqual([[], [waiting.id], [waiting.id], [waiting.id, asking.id]]);
  });

  it("closes no tab the person opened themself, and names no page for one that shows none", async () => {
    const tab: PaneTab = await openAsync("links");

    raise(tab, WebViewDownloadState.Completed);

    expect([context.closed, pages.downloads.rows().map(t => t.page)]).toEqual([[], [null]]);
  });

  it("names no page for a download whose tab is gone", async () => {
    await openAsync("links", "https://docs.example.com/");

    context.webViews.raiseDownload(DownloadValues.of(WebViewDownloadState.Progressing, "download-1", "report.pdf", "gone"));

    expect(pages.downloads.rows().map(t => t.page)).toEqual([null]);
  });

  it("empties the ended downloads as the person's browsing data is cleared, and not as a chat's is", async () => {
    context.webViews.answer("removeDownloadAsync", () => Promise.resolve(true));
    raise(await openAsync("links"), WebViewDownloadState.Completed);

    context.emit("browser.iconsCleared", "workspace-1");
    const before: number = pages.downloads.rows().length;
    context.emit("browser.iconsCleared", "links");

    await vi.waitFor(() => expect(pages.downloads.rows()).toEqual([]));
    expect(before).toBe(1);
  });
});
