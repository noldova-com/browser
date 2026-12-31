/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, PageRequest } from "@noldova/browser.protocol";
import { WebViewEventKind, WebViewPermission, WebViewPermissionAnswer, WebViewPermissionSetting, WebViewSitePermission } from "@noldova/desktop.protocol";
import { WebViewDismissal } from "@noldova/desktop.window";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AddressRefusal } from "../../../src/app/enums/address-refusal.ts";
import { RefusedRequest } from "../../../src/app/enums/refused-request.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import type { PermissionQuestion } from "../../../src/app/models/permission-question.ts";
import { SiteDetail } from "../../../src/app/models/site-detail.ts";
import { ViewRefusalEvent } from "../../../src/app/models/view-refusal-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const SITE: string = "https://photos.example.com";
const PAGE: string = `${SITE}/call`;
const NEXT: string = "https://docs.example.com/";
const LOCAL: string = "http://localhost:3000/";
const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("Pages and what a page may use", () => {
  let context: WindowContext;
  let pages: Pages;
  let asking: readonly string[];

  async function openAsync(instance: string = INSTANCE, profileKey: string = "links"): Promise<PaneTab> {
    context.answerRequest = (method, parameters) => WindowContextAnswers.answerAsync(method, parameters, profileKey, asking);
    pages = new Pages(context);
    const tab: PaneTab | null = await pages.showAsync(instance);
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    viewOf(tab).mount(document.createElement("div"));
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain(`navigate ${PAGE}`));
    viewOf(tab).emit(new ViewStateEvent(PAGE, "Call", false, false, false));
    return tab;
  }

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  function markers(): readonly unknown[] {
    return context.titles.filter(t => !Object.isUndefined(t.update.marker)).map(t => t.update.marker);
  }

  beforeEach(() => {
    context = new WindowContext();
    asking = [];
  });

  it("opens no tab outside Browser, for a dropped request or after the window closes", async () => {
    pages = new Pages(context);
    await pages.openBrowserLinkAsync(PAGE);
    expect(context.requests.some(t => t.method === BrowserMethods.prepareBrowserLink)).toBe(false);
    context.answer("isBrowserApp", true);
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.prepareBrowserLink ? Promise.resolve({ kind: "Left" }) : answer(method, parameters);
    await pages.openBrowserLinkAsync(PAGE);
    context.answerRequest = answer;
    const pending = pages.openBrowserLinkAsync(PAGE);
    pages.close();
    await pending;
    expect(context.opened).toEqual([]);
  });

  it.each([AddressRefusal.NeverAllowed, AddressRefusal.ExternalLinkFailed])("shows %s in a separate tab without navigating to the external address", async reason => {
    context.answer("isBrowserApp", true);
    pages = new Pages(context);
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.prepareBrowserLink)
        return answer(method, parameters);
      return reason === AddressRefusal.ExternalLinkFailed ? Promise.reject(new TypeError(PAGE)) : Promise.resolve({ kind: "Refused", reason });
    };
    await pages.openBrowserLinkAsync(PAGE);
    const opened = context.opened[0];
    if (Object.isUndefined(opened))
      throw new MissingPartError("refusal tab");
    const tab = await pages.showAsync(opened.instance);
    if (Object.isNull(tab))
      throw new MissingPartError("refusal page");
    viewOf(tab).mount(document.createElement("div"));
    expect(tab.controller.status.refusedAddress).toBe(reason);
    expect(viewOf(tab).calls).toEqual(["mount"]);
    expect(context.logs.join()).not.toContain(PAGE);
  });

  it.each([PAGE, LOCAL])("opens %s from another program with no press and asks again despite a saved Allow", async address => {
    context.answer("isBrowserApp", true);
    pages = new Pages(context);
    await pages.listings.readAsync();
    await pages.openBrowserLinkAsync(address);
    const opened = context.opened[0];
    if (Object.isUndefined(opened))
      throw new MissingPartError("external tab");
    const tab = await pages.showAsync(opened.instance);
    if (Object.isNull(tab))
      throw new MissingPartError("external page");
    const view = viewOf(tab);
    view.mount(document.createElement("div"));
    await vi.waitFor(() => expect(view.calls).toContain(`navigate ${address}`));
    expect([view.asked, view.openedLocal, view.keptAsking]).toEqual([[], [address], [address]]);
  });

  it("asks again in a restored tab an agent has controlled, on a link the person pressed there and its redirects, but not at an address they type", async () => {
    asking = [INSTANCE];
    context.views.script(NEXT, { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
    const tab: PaneTab = await openAsync();

    viewOf(tab).emit(new ViewRefusalEvent(NEXT, "https://docs.example.com", false, true));
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain("navigate https://www.example.com/"));
    await pages.goToAsync(tab, "other.example");

    expect(viewOf(tab).keptAsking).toEqual([PAGE, NEXT, "https://www.example.com/"]);
    expect(viewOf(tab).calls).toContain("navigate https://other.example/");
    expect(pages.keepsAsking(tab)).toBe(true);
  });

  it("lets an earlier answer count in a tab no agent has controlled, and never in a page of an app's workspace", async () => {
    const own: PaneTab = await openAsync();
    const isOwnAsking: boolean = pages.keepsAsking(own);
    const kept: readonly string[] = viewOf(own).keptAsking;
    context = new WindowContext();
    const other: PaneTab = await openAsync("3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", "workspace-1");

    expect([isOwnAsking, kept, pages.keepsAsking(other), viewOf(other).keptAsking]).toEqual([false, [], true, [PAGE]]);
  });

  it("asks again in a restored tab an agent has controlled when the person's Reload opens its address on this computer, and not in a tab of their own", async () => {
    const kept: unknown[] = [];
    for (const instances of [[INSTANCE], new Array<string>()]) {
      asking = instances;
      context = new WindowContext();
      context.answer("isBrowserApp", true);
      context.answerRequest = (method, parameters) => WindowContextAnswers.answerAsync(method, parameters, "links", asking, LOCAL);
      pages = new Pages(context);
      const tab: PaneTab | null = await pages.showAsync(INSTANCE);
      if (Object.isNull(tab))
        throw new MissingPartError("shown page");
      viewOf(tab).mount(document.createElement("div"));
      await vi.waitFor(() => expect(pages.keepsAsking(tab)).toBe(instances.length > 0));
      await tab.controller.reloadAsync();
      kept.push([viewOf(tab).openedLocal, viewOf(tab).keptAsking]);
    }

    expect(kept).toEqual([[[LOCAL], [LOCAL]], [[LOCAL], []]]);
  });

  it("marks the tab with the camera or the microphone the person let its site use, before who it is shared with, until the page is left", async () => {
    const tab: PaneTab = await openAsync();
    context.emit(BrowserEvents.pageShares, { shares: [{ instance: tab.id, session: "session-1", agentName: "Scout", sites: [] }] });

    viewOf(tab).emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera", "Microphone"] });
    viewOf(tab).emit(new ViewStateEvent(NEXT, "Docs", false, false, false));

    expect(markers()).toEqual([
      { glyph: "group", label: "Shared with Scout" }, { glyph: "videocam", label: "This site may use your camera and microphone" }, { glyph: "group", label: "Shared with Scout" }
    ]);
  });

  it("reads and keeps the site's choices, and loads the page again so that it sees the new one", async () => {
    const tab: PaneTab = await openAsync();
    const kept: unknown[] = [];
    context.webViews.answer("permissionsAsync", () => Promise.resolve([new WebViewSitePermission(SITE, WebViewPermission.Camera, WebViewPermissionSetting.Block)]));
    context.webViews.answer("setPermissionAsync", (profileKey, choice) => {
      kept.push([profileKey, choice.toJson()]);
      return Promise.resolve(true);
    });

    const rows: readonly SiteDetail[] = await pages.readPermissionsAsync(tab);
    await pages.choosePermissionAsync(tab, new SiteDetail(SITE, WebViewPermission.Camera, WebViewPermissionSetting.Allow));

    expect(rows.map(t => [t.permission, t.setting])).toEqual([["Camera", "Block"], ["Microphone", "Ask"], ["ClipboardRead", "Ask"]]);
    expect(kept).toEqual([["links", { origin: SITE, permission: "Camera", setting: "Allow" }]]);
    expect(viewOf(tab).calls.at(-1)).toBe("reload");
  });

  it("takes the tab's mark away once the person took the choice back and the new document has loaded, but not when the page stays", async () => {
    const tab: PaneTab = await openAsync();
    context.webViews.answer("setPermissionAsync", () => Promise.resolve(true));
    viewOf(tab).emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera", "Microphone"] });
    const used: unknown[] = [];

    for (const setting of [WebViewPermissionSetting.Allow, WebViewPermissionSetting.Block]) {
      await pages.choosePermissionAsync(tab, new SiteDetail(SITE, WebViewPermission.Camera, setting));
      used.push(tab.permissions.used());
      viewOf(tab).raiseDismissal(WebViewDismissal.Navigation);
      viewOf(tab).emit(new ViewStateEvent(`${SITE}/call`, "Photos", false, false, false));
      used.push(tab.permissions.used());
    }

    expect(used).toEqual([["Camera", "Microphone"], ["Camera", "Microphone"], ["Camera", "Microphone"], ["Microphone"]]);
  });

  it.each([[WebViewPermission.Camera, "videocam", "camera"], [WebViewPermission.Microphone, "mic", "microphone"]])(
    "takes the tab's mark away when Noldova Desktop ended the site's %s, loads nothing again, leaves another tab's mark, and shows it again once the site is allowed", async (device, glyph, name) => {
      const tab: PaneTab = await openAsync();
      const other: PaneTab | null = await pages.showAsync("3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d");
      if (Object.isNull(other))
        throw new MissingPartError("other page");
      viewOf(other).emitOther(WebViewEventKind.PermissionUsed, { origin: "https://calls.example.com", permissions: [device] });
      viewOf(tab).emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: [device] });
      context.webViews.answer("setPermissionAsync", () => {
        viewOf(tab).emitOther(WebViewEventKind.DevicesEnded, { origin: SITE, permissions: [device] });
        return Promise.resolve(true);
      });

      await pages.choosePermissionAsync(tab, new SiteDetail(SITE, device, WebViewPermissionSetting.Block));
      const ended: unknown[] = [tab.permissions.used(), other.permissions.used(), viewOf(tab).calls.includes("reload"), viewOf(tab).dismissalWatches];
      viewOf(tab).emitOther(WebViewEventKind.PermissionRequested, { id: "1", origin: SITE, permissions: [device], fromPress: true, canRemember: true });
      const question: PermissionQuestion | null = tab.permissions.question();
      if (Object.isNull(question))
        throw new MissingPartError("question");
      await tab.permissions.answerAsync(question, WebViewPermissionAnswer.Allow);

      expect(ended).toEqual([[], [device], false, 0]);
      const mark: unknown = { glyph, label: `This site may use your ${name}` };
      expect(markers()).toEqual([mark, mark, null, mark]);
    });

  it("keeps no choice for another site than its row's, and loads the tab's next page neither again nor with a message", async () => {
    const tab: PaneTab = await openAsync();
    const detail: SiteDetail = new SiteDetail(SITE, WebViewPermission.Camera, WebViewPermissionSetting.Allow);
    const kept: unknown[] = [];
    context.webViews.answer("setPermissionAsync", (_profileKey, choice) => {
      kept.push(choice.toJson());
      viewOf(tab).emit(new ViewStateEvent(NEXT, "Docs", false, false, false));
      return Promise.resolve(false);
    });

    await pages.choosePermissionAsync(tab, detail);
    await pages.choosePermissionAsync(tab, detail);

    expect(kept).toEqual([{ origin: SITE, permission: "Camera", setting: "Allow" }]);
    expect([tab.controller.status.refusedRequest, viewOf(tab).calls]).toEqual([null, ["mount", `navigate ${PAGE}`]]);
  });

  it("says when a choice wasn't saved, and loads nothing again", async () => {
    const tab: PaneTab = await openAsync();
    context.webViews.answer("setPermissionAsync", () => Promise.resolve(false));

    await pages.choosePermissionAsync(tab, new SiteDetail(SITE, WebViewPermission.Camera, WebViewPermissionSetting.Allow));

    expect([tab.controller.status.refusedRequest, viewOf(tab).calls]).toEqual([RefusedRequest.SitePermissions, ["mount", `navigate ${PAGE}`]]);
  });

  it("keeps no choice while an agent acts in the tab, and has none to read for no tab, a tab it doesn't show or a page that can't ask", async () => {
    const tab: PaneTab = await openAsync();
    const detail: SiteDetail = new SiteDetail(SITE, WebViewPermission.Camera, WebViewPermissionSetting.Allow);
    context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });

    await pages.choosePermissionAsync(tab, detail);
    await pages.choosePermissionAsync(null, detail);
    viewOf(tab).emit(new ViewStateEvent("http://photos.example.com/", "Photos", false, false, false));
    const rows: readonly unknown[] = [await pages.readPermissionsAsync(null), await pages.readPermissionsAsync(tab)];
    const others: Pages = new Pages(new WindowContext());

    expect([rows, others.keepsAsking(tab), viewOf(tab).calls]).toEqual([[[], []], false, ["mount", `navigate ${PAGE}`]]);
  });
});

// The runtime part's answers for one restored tab.
class WindowContextAnswers {
  public static async answerAsync(method: string, parameters: JsonValue, profileKey: string, asking: readonly string[], url: string = PAGE): Promise<JsonValue> {
    switch (method) {
      case BrowserMethods.claimPage:
        return { agentName: null, isClaimed: true, isHere: false, record: { instance: PageRequest.fromJson(parameters).instance, profileKey, url } };
      case BrowserMethods.readListedPages:
        return { held: [], opened: [], asking: [...asking] };
      case BrowserMethods.allowTypedAddress:
      case BrowserMethods.passTypedRedirect:
        return { kind: "Allowed", origin: "https://example.com" };
      default:
        return new WindowContext().answerRequest(method, parameters);
    }
  }
}
