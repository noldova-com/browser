/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewAction, WebViewEventKind, type WebViewNavigation, WebViewZooms } from "@noldova/desktop.protocol";
import { TypedAddressRefusal } from "@noldova/browser.protocol";
import type { IWebViewFound } from "@noldova/desktop.window";
import { describe, expect, it, vi } from "vitest";

import { PaneState } from "../../../src/app/enums/pane-state.ts";
import { RefusedRequest } from "../../../src/app/enums/refused-request.ts";
import { PaneUnavailableException } from "../../../src/app/exceptions/pane-unavailable.exception.ts";
import { PageLead } from "../../../src/app/models/page-lead.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { PopupOffer } from "../../../src/app/models/popup-offer.ts";
import { ViewCloseEvent } from "../../../src/app/models/view-close-event.ts";
import { ViewCrashEvent } from "../../../src/app/models/view-crash-event.ts";
import { ViewHistoryEvent } from "../../../src/app/models/view-history-event.ts";
import { ViewKeyEvent } from "../../../src/app/models/view-key-event.ts";
import { ViewLoadFailureEvent } from "../../../src/app/models/view-load-failure-event.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { ViewProfileClearedEvent } from "../../../src/app/models/view-profile-cleared-event.ts";
import { RefusalCause } from "../../../src/app/enums/refusal-cause.ts";
import { ViewRefusalEvent } from "../../../src/app/models/view-refusal-event.ts";
import { ViewRequestRefusalEvent } from "../../../src/app/models/view-request-refusal-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { ViewFaviconEvent } from "../../../src/app/models/view-favicon-event.ts";
import { ViewZoomEvent } from "../../../src/app/models/view-zoom-event.ts";
import { NavigationStarts } from "../../../src/app/services/navigation-starts.ts";
import { PaneController } from "../../../src/app/services/pane-controller.ts";
import { Resources } from "../../../src/resources.ts";
import { FakeWebView, FakeWebViews, WebViewValues } from "../../fixtures/fake-web-views.fixture.ts";

describe("PaneController", () => {
  function open(): { surface: FakeWebViews; view: FakeWebView; controller: PaneController } {
    const surface: FakeWebViews = new FakeWebViews();
    const view: FakeWebView = surface.open("workspace-1");
    return { surface, view, controller: new PaneController(view) };
  }

  it("takes the line that no app opened a link away once another link asks, and leaves any other line", () => {
    const { view, controller } = open();
    const lines: unknown[] = [];
    for (const request of [RefusedRequest.AppMissing, RefusedRequest.Download]) {
      view.emit(new ViewRequestRefusalEvent(request, "https://one.example"));
      const before: unknown = controller.status.refusedRequest;
      view.emitOther(WebViewEventKind.AppLinkRequested, { id: "1", origin: "https://one.example", scheme: "example-meetings", app: "Example Meetings" });
      lines.push([before, controller.status.refusedRequest]);
    }

    expect(lines).toEqual([[RefusedRequest.AppMissing, null], [RefusedRequest.Download, RefusedRequest.Download]]);
  });

  it("adds no line for a link before the one that asks, and shows that one's own once it failed", () => {
    const { view, controller } = open();
    const missing = (): void => view.emit(new ViewRequestRefusalEvent(RefusedRequest.AppMissing, "https://one.example"));
    view.emitOther(WebViewEventKind.AppLinkRequested, { id: "2", origin: "https://one.example", scheme: "example-chat", app: "Example Chat" });
    missing();
    const lines: unknown[] = [controller.status.refusedRequest];
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    lines.push(controller.status.refusedRequest);
    controller.dismissRequest();
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "2" });
    missing();
    lines.push(controller.status.refusedRequest);

    expect(lines).toEqual([null, RefusedRequest.Download, RefusedRequest.AppMissing]);
  });

  it("starts empty", () => {
    expect(open().controller.status.state).toBe(PaneState.Empty);
  });

  it("follows the page through a load and tells each listener of each change", async () => {
    const { surface, controller } = open();
    surface.script("https://one.example/", { kind: "load", title: "One" });
    const states: string[] = [];
    controller.onChange(t => states.push(t.state));

    expect(await controller.navigateAsync("https://one.example/")).toEqual(WebViewValues.started);

    expect(states).toEqual([PaneState.Loading, PaneState.Loaded]);
    expect(controller.status.url).toBe("https://one.example/");
    expect(controller.status.title).toBe("One");
  });

  it("goes back, forward, reloads and stops through the view, and passes on its answers", async () => {
    const { view, controller } = open();
    await controller.navigateAsync("https://one.example/");
    await controller.navigateAsync("https://two.example/");

    expect(await controller.goBackAsync()).toEqual(WebViewValues.started);
    expect(controller.status.url).toBe("https://one.example/");
    expect(controller.status.canGoForward).toBe(true);
    expect(await controller.goForwardAsync()).toEqual(WebViewValues.started);
    expect(controller.status.url).toBe("https://two.example/");
    expect(await controller.goForwardAsync()).toEqual(WebViewValues.noHistory);
    expect(await controller.reloadAsync()).toEqual(WebViewValues.started);
    expect(await controller.stopAsync()).toEqual(WebViewValues.started);

    expect(controller.status.state).toBe(PaneState.Loaded);
    expect(view.calls).toEqual(["navigate https://one.example/", "navigate https://two.example/", "back", "forward", "forward", "reload", "stop"]);
  });

  it("tells each navigation it starts before the view gets it, not a stop or a page's own load, until the listener stops or it closes", async () => {
    const { view, controller } = open();
    const seen: string[] = [];
    const stop: () => void = NavigationStarts.listen(controller, () => seen.push(`start after ${String(view.calls.length)} calls`));
    NavigationStarts.listen(controller, () => seen.push("other"));

    await controller.navigateAsync("https://one.example/");
    await controller.navigateAsync("https://two.example/");
    await controller.goBackAsync();
    await controller.goForwardAsync();
    await controller.reloadAsync();
    await controller.stopAsync();
    view.emit(new ViewStateEvent("https://three.example/", "Three", true, true, false));
    stop();
    await controller.reloadAsync();
    controller.close();
    await controller.navigateAsync("https://four.example/").catch(() => undefined);

    expect(seen).toEqual(["start after 0 calls", "other", "start after 1 calls", "other", "start after 2 calls", "other", "start after 3 calls", "other", "start after 4 calls", "other", "other"]);
  });

  it.each([
    { what: "Reload", name: "reloadAsync", ask: (t: PaneController): Promise<unknown> => t.reloadAsync() },
    { what: "Back", name: "goBackAsync", ask: (t: PaneController): Promise<unknown> => t.goBackAsync() },
    { what: "Forward", name: "goForwardAsync", ask: (t: PaneController): Promise<unknown> => t.goForwardAsync() },
    { what: "a copy's first page", name: "navigateAsync", ask: (t: PaneController): Promise<unknown> => t.openCopyAsync("https://late.example/", false, false) },
    { what: "an address", name: "navigateAsync", ask: (t: PaneController): Promise<unknown> => t.navigateAsync("https://late.example/") }
  ] as const)("shows a late refusal of $what only while the person asked for nothing newer", async ({ name, ask }) => {
    const refusals: (string | null)[] = [];
    for (const isNewer of [false, true]) {
      const { surface, view, controller } = open();
      surface.script("https://newer.example/", { kind: "refuse" });
      await controller.navigateAsync("https://one.example/");
      const answer: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
      vi.spyOn(view, name).mockReturnValueOnce(answer.promise);
      const asked: Promise<unknown> = ask(controller);
      if (isNewer)
        await controller.navigateAsync("https://newer.example/");
      answer.resolve(WebViewValues.refused("https://late.example"));
      expect(await asked).toEqual(WebViewValues.refused("https://late.example"));
      refusals.push(controller.status.refusedOrigin);
    }

    expect(refusals).toEqual(["https://late.example", "https://newer.example"]);
  });

  it("says that it left a waiting address also when Noldova Desktop's Stop fails, and nothing without one", async () => {
    const { view, controller } = open();
    const answer: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
    vi.spyOn(view, "navigateAsync").mockReturnValueOnce(answer.promise);
    const stop = vi.spyOn(view, "stopAsync").mockRejectedValueOnce(new Error("The web view is closed."));
    const without: boolean = controller.dropUnanswered();
    const going: Promise<WebViewNavigation> = controller.navigateAsync("https://late.example/", true);

    expect([without, controller.dropUnanswered(), stop.mock.calls.length]).toEqual([false, true, 1]);
    answer.resolve(WebViewValues.refused("https://late.example"));
    await going;
    expect(controller.status.state).toBe(PaneState.Empty);
  });

  it("shows a refused answer to a navigation or a move, a refused redirect, and a crash", async () => {
    const { surface, view, controller } = open();
    surface.script("https://refused.example/", { kind: "refuse" });
    surface.script("https://old.example/", { kind: "redirect", to: "https://refused.example/", title: "" });

    expect(await controller.navigateAsync("https://refused.example/")).toEqual(WebViewValues.refused("https://refused.example"));
    expect(controller.status.state).toBe(PaneState.Refused);
    expect(controller.status.refusedOrigin).toBe("https://refused.example");

    await controller.navigateAsync("https://one.example/");
    await controller.navigateAsync("https://two.example/");
    surface.script("https://one.example/", { kind: "refuse" });
    expect(await controller.goBackAsync()).toEqual(WebViewValues.refused("https://one.example"));
    expect(controller.status.refusedOrigin).toBe("https://one.example");

    await controller.navigateAsync("https://old.example/");
    expect(controller.status.state).toBe(PaneState.Refused);
    expect(controller.status.refusedOrigin).toBe("https://refused.example");
    expect(controller.status.failureReason).toBeNull();
    expect(controller.status.url).toBe("https://two.example/");

    view.crash();
    expect(controller.status.state).toBe(PaneState.Crashed);
  });

  it("loads a crashed page's address again on reload, since the view answers a crashed page's reload with no history", async () => {
    const { surface, view, controller } = open();
    surface.script("https://one.example/", { kind: "load", title: "One" });
    await controller.navigateAsync("https://one.example/");
    view.crash();

    expect(await controller.reloadAsync()).toEqual(WebViewValues.started);

    expect([controller.status.state, controller.status.url, controller.status.title]).toEqual([PaneState.Loaded, "https://one.example/", "One"]);
    expect(view.calls).toEqual(["navigate https://one.example/", "reload", "navigate https://one.example/"]);
  });

  it("asks the person again for what the page may use when a reload loads the address anew, as long as its tab says so", async () => {
    const view: FakeWebView = new FakeWebViews().open("workspace-1");
    view.mount(document.createElement("div"));
    let keepsAsking: boolean = true;
    const controller: PaneController = new PaneController(view, () => false, () => null, () => keepsAsking);
    for (const isAsking of [true, false]) {
      keepsAsking = isAsking;
      await controller.navigateAsync("http://192.168.1.20/", true, true);
      view.crash();
      await controller.reloadAsync();
    }

    expect([view.openedLocal, view.keptAsking]).toEqual([new Array(4).fill("http://192.168.1.20/"), ["http://192.168.1.20/"]]);
  });

  it("shows the file notice when Desktop cannot restore the saved file", async () => {
    const { surface, controller } = open();
    const url = "file:///Resume.html";
    surface.script(url, { kind: "refuse" });
    controller.bringBack(url);
    await controller.navigateAsync(url, false, true, true);
    expect(controller.status.state).toBe(PaneState.Failed);
    expect(controller.status.url).toBe(url);
    expect(controller.status.failureReason).toBe("ERR_FILE_ACCESS_DENIED");
  });

  it("keeps the name when a copy of a file tab has no access", async () => {
    const { surface, controller } = open();
    const url = "file:///Copy.html";
    surface.script(url, { kind: "refuse" });
    await controller.openCopyAsync(url, false, false);
    expect(controller.status).toMatchObject({ state: PaneState.Failed, url, failureReason: "ERR_FILE_ACCESS_DENIED" });
  });

  it("opens the address a tab came back with as the one that brings its pages back, until a page shows, also after a refusal", async () => {
    const { surface, view, controller } = open();
    surface.script("https://one.example/", { kind: "refuse" });
    controller.bringBack("https://one.example/");
    await controller.navigateAsync("https://one.example/");
    surface.script("https://one.example/", { kind: "load", title: "One" });
    await controller.navigateAsync("https://one.example/");
    await controller.navigateAsync("https://one.example/");

    expect([view.calls.length, view.openings]).toEqual([3, ["https://one.example/", "https://one.example/"]]);
  });

  it("brings back no pages once the view shows a page by itself", async () => {
    const shown = open();
    shown.controller.bringBack("https://one.example/");
    shown.view.emit(new ViewStateEvent("about:blank", "", false, false, false));
    shown.view.emit(new ViewStateEvent("https://two.example/", "Two", false, false, false));
    await shown.controller.navigateAsync("https://one.example/");

    expect(shown.view.openings).toEqual([]);
  });

  it("goes to the address a tab came back with before another one the person types, not as their press, until its pages came back", async () => {
    const { surface, view, controller } = open();
    surface.script("http://192.168.1.20/", { kind: "refuse" });
    surface.script("https://refused.example/", { kind: "refuse" });
    controller.bringBack("http://192.168.1.20/");
    await controller.navigateAsync("https://refused.example/", true);
    await controller.navigateAsync("https://two.example/", true);
    await controller.navigateAsync("https://three.example/", true);

    expect(view.calls).toEqual(["navigate http://192.168.1.20/", "navigate https://refused.example/", "navigate http://192.168.1.20/", "navigate https://two.example/", "navigate https://three.example/"]);
    expect([view.openings, view.asked, view.openedLocal, controller.status.url]).toEqual([["http://192.168.1.20/", "http://192.168.1.20/"],
      ["https://refused.example/", "https://two.example/", "https://three.example/"], [], "https://three.example/"]);
  });

  it("goes there once when it loads, and says nothing of its own failure", async () => {
    const { view, controller } = open();
    controller.bringBack("https://one.example/");
    await controller.navigateAsync("https://two.example/", true);
    await controller.navigateAsync("https://three.example/", true);
    const closed = open();
    closed.controller.bringBack("https://one.example/");
    closed.view.close();

    await expect(closed.controller.navigateAsync("https://two.example/", true)).rejects.toThrow();
    expect(view.openings).toEqual(["https://one.example/"]);
  });

  it("asks again in the pages a tab an agent acted in comes back with, whichever address the person goes to first", async () => {
    const asked: unknown[] = [];
    for (const [keepsAsking, url] of [[true, "https://one.example/"], [true, "https://two.example/"], [false, "https://one.example/"], [false, "https://two.example/"]] as const) {
      const view: FakeWebView = new FakeWebViews().open("links");
      const controller: PaneController = new PaneController(view, () => true, () => null, () => keepsAsking);
      controller.bringBack("https://one.example/");
      await controller.navigateAsync(url, true);
      asked.push([view.openings, view.keptAsking]);
    }

    expect(asked).toEqual([[["https://one.example/"], ["https://one.example/"]], [["https://one.example/"], ["https://one.example/"]], [["https://one.example/"], []], [["https://one.example/"], []]]);
  });

  it("keeps the person's address theirs in a tab that comes back, whose new view tells its own start at about:blank first", async () => {
    const surface: FakeWebViews = new FakeWebViews();
    const view: FakeWebView = surface.open("links");
    const controller: PaneController = new PaneController(view, undefined, undefined, undefined, t => t === "http://192.168.1.20/");
    surface.script("http://192.168.1.20/", { kind: "unheard" });
    await controller.navigateAsync("http://192.168.1.20/", false, true);
    for (const address of [Resources.blankPage, "http://192.168.1.20/"])
      view.emit(new ViewStateEvent(address, address, true, false, false));
    view.emit(new ViewStateEvent("http://192.168.1.20/", "Router", false, false, false));
    const isLed: boolean = controller.isLed;
    view.crash();
    await controller.reloadAsync();

    expect([isLed, view.openedLocal, view.led]).toEqual([false, new Array(2).fill("http://192.168.1.20/"), []]);
  });

  it("opens a copy as a page's choice where a page led the first tab there, and brings it back as that after a crash", async () => {
    const { view, controller } = open();
    await controller.openCopyAsync("http://192.168.1.20/", false, false, new PageLead(null));
    view.crash();
    await controller.reloadAsync();

    expect([view.openings, view.openedLocal, view.led]).toEqual([["http://192.168.1.20/"], [], new Array(2).fill(["http://192.168.1.20/", null, null])]);
  });

  it("brings back a crashed page on this computer or its network only when the person opened it here themself", async () => {
    const asked = open();
    await asked.controller.navigateAsync("http://192.168.1.20/", true, true);
    asked.view.crash();
    await asked.controller.reloadAsync();
    await asked.controller.navigateAsync("https://one.example/");
    asked.view.crash();
    await asked.controller.reloadAsync();
    const unasked = open();
    await unasked.controller.navigateAsync("http://192.168.1.20/");
    unasked.view.crash();
    await unasked.controller.reloadAsync();
    const redirected = open();
    await redirected.controller.navigateAsync("http://192.168.1.20/", true, true);
    redirected.view.emit(new ViewRefusalEvent("http://192.168.1.20/reboot", "http://192.168.1.20", true));
    redirected.view.crash();
    await redirected.controller.reloadAsync();

    expect([asked.view.openedLocal, unasked.view.openedLocal, redirected.view.openedLocal]).toEqual([["http://192.168.1.20/", "http://192.168.1.20/"], [], ["http://192.168.1.20/"]]);
  });

  it("brings back a crashed page a page led the tab to as that page's choice again, never as the person's", async () => {
    const { view, controller } = open();
    await controller.navigateAsync("http://127.0.0.1:1455/", false, false, false, null, new PageLead("https://one.example", "form-1"));
    view.crash();
    await controller.reloadAsync();

    expect([view.led, view.openedLocal]).toEqual([new Array(2).fill(["http://127.0.0.1:1455/", "https://one.example", "form-1"]), []]);
  });

  it("brings back a crashed page a page led to, or one the tab came back to, as a page's choice, and only the person's own opening as theirs", async () => {
    const local: string = "http://127.0.0.1:1455/x";
    const form: PageLead = new PageLead("https://one.example", "form-1");
    const state = (view: FakeWebView, url: string): void => view.emit(new ViewStateEvent(url, "", false, false, false));
    const cases: Readonly<Record<string, (controller: PaneController, view: FakeWebView, surface: FakeWebViews) => Promise<void>>> = {
      "opened by the person": async t => void await t.navigateAsync(local, true, true),
      "moved within by its own page": async (t, view) => {
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        state(view, local);
      },
      "led to in a new tab": async t => void await t.navigateAsync(local, false, false, false, null, form),
      "led to, then gone back to after a typed address": async (t, view) => {
        await t.navigateAsync(local, false, false, false, null, form);
        await t.navigateAsync("https://two.example/", true);
        state(view, local);
      },
      "led to, then gone back to after a link": async (t, view) => {
        await t.navigateAsync(local, false, false, false, null, form);
        state(view, "https://two.example/");
        state(view, local);
      },
      "led to, then moved within by its own page": async (t, view) => {
        await t.navigateAsync("http://127.0.0.1:1455/", false, false, false, null, form);
        state(view, local);
      },
      "opened by the person, then led to from another site": async (t, view) => {
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        state(view, "https://two.example/");
        state(view, local);
      },
      "opened by the person, then led to that very address from another site": async (t, view) => {
        await t.navigateAsync(local, true, true);
        state(view, "https://two.example/");
        state(view, local);
      },
      "come back as the person's, then gone back to one from before the restart": async (t, view) => {
        await t.navigateAsync("http://127.0.0.1:1455/", false, true);
        const going: Promise<unknown> = t.goBackAsync();
        state(view, local);
        await going;
      },
      "opened by the person, then led to in the same tab": async t => {
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        await t.navigateAsync(local, false, false, false, null, form);
      },
      "led to by the tab's own page": async (t, view) => {
        await t.navigateAsync("https://one.example/", true);
        state(view, local);
      },
      "typed, but stopped before it came, then led to": async (t, view, surface) => {
        await t.navigateAsync("https://one.example/", true);
        surface.script(local, { kind: "awaited" });
        await t.navigateAsync(local, true, true);
        await t.stopAsync();
        state(view, local);
      },
      "led to, then gone back to after another address of the site was typed": async (t, view) => {
        await t.navigateAsync(local, false, false, false, null, form);
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        expect(t.isLed).toBe(false);
        await t.goBackAsync();
        expect(view.calls.at(-1)).toBe("back");
      },
      "led to, then gone forward to from an address of the site the person typed": async t => {
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        await t.navigateAsync(local, false, false, false, null, form);
        await t.goBackAsync();
        await t.reloadAsync();
        await t.goForwardAsync();
      },
      "led to, then another address of the site typed, but stopped before it came": async (t, _, surface) => {
        await t.navigateAsync(local, false, false, false, null, form);
        surface.script("http://127.0.0.1:1455/", { kind: "awaited" });
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        await t.stopAsync();
      },
      "led to, then another address of the site typed, shown while it loaded, and stopped": async (t, view) => {
        await t.navigateAsync(local, false, false, false, null, form);
        await t.navigateAsync("http://127.0.0.1:1455/", true, true);
        await t.stopAsync();
        state(view, local);
      },
      "led to, then typed itself": async t => {
        await t.navigateAsync(local, false, false, false, null, form);
        await t.navigateAsync(local, true, true);
      },
      "typed over a page's address, then gone back and forward to": async t => {
        await t.navigateAsync("http://127.0.0.1:1455/", false, false, false, null, form);
        await t.navigateAsync(local, true, true);
        await t.goBackAsync();
        expect(t.isLed).toBe(true);
        await t.goForwardAsync();
      },
      "led on to by a sign-in's address": async (t, view) => {
        await t.navigateAsync("https://sign-in.example/", false, false, false, null, form);
        state(view, local);
      }
    };
    const answers: Record<string, unknown> = {};
    for (const [name, openAsync] of Object.entries(cases)) {
      const surface: FakeWebViews = new FakeWebViews();
      const view: FakeWebView = surface.open("links");
      const controller: PaneController = new PaneController(view, undefined, undefined, undefined, t => t.startsWith("http://127.0.0.1:1455/"));
      await openAsync(controller, view, surface);
      const isLed: boolean = controller.isLed;
      const before: readonly [number, number] = [view.openedLocal.length, view.led.length];
      view.crash();
      await controller.reloadAsync();
      expect([name, view.calls.at(-1)]).toEqual([name, `navigate ${local}`]);
      answers[name] = [isLed, view.openedLocal.slice(before[0]), view.led.slice(before[1])];
    }

    const persons: unknown = [false, [local], []];
    const pages: unknown = [true, [], [[local, null, null]]];
    expect(answers).toEqual({
      "opened by the person": persons,
      "moved within by its own page": persons,
      "led to in a new tab": [true, [], [[local, "https://one.example", "form-1"]]],
      "led to, then gone back to after a typed address": pages,
      "led to, then gone back to after a link": pages,
      "led to, then moved within by its own page": pages,
      "opened by the person, then led to from another site": pages,
      "opened by the person, then led to that very address from another site": pages,
      "come back as the person's, then gone back to one from before the restart": pages,
      "opened by the person, then led to in the same tab": [true, [], [[local, "https://one.example", "form-1"]]],
      "led to by the tab's own page": pages,
      "typed, but stopped before it came, then led to": pages,
      "led to, then gone back to after another address of the site was typed": pages,
      "led to, then gone forward to from an address of the site the person typed": pages,
      "led to, then another address of the site typed, but stopped before it came": [true, [], [[local, "https://one.example", "form-1"]]],
      "led to, then another address of the site typed, shown while it loaded, and stopped": pages,
      "led to, then typed itself": persons,
      "typed over a page's address, then gone back and forward to": persons,
      "led on to by a sign-in's address": pages
    });
  });

  it("gives a user name and a password to the view alone", async () => {
    const { view, controller } = open();
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));

    await controller.navigateAsync("http://admin:secret@192.168.1.20/", true, true, false, "http://192.168.1.20/");

    expect(view.calls).toEqual(["navigate http://admin:secret@192.168.1.20/"]);
    expect(JSON.stringify(statuses)).not.toContain("secret");
  });

  it("says that the app itself uses the port when the answer does", async () => {
    const { surface, controller } = open();
    surface.script("http://127.0.0.1:4100/", { kind: "refuse", isAppPort: true });

    await controller.navigateAsync("http://127.0.0.1:4100/", true, true);

    expect([controller.status.state, controller.status.refusalCause]).toEqual([PaneState.Refused, RefusalCause.AppPort]);
  });

  it("gives a refused address on this computer or its network no way in by a reload", async () => {
    const surface: FakeWebViews = new FakeWebViews();
    const view: FakeWebView = surface.open("links");
    const controller: PaneController = new PaneController(view, undefined, undefined, undefined, () => true);
    surface.script("http://192.168.1.20/", { kind: "refuse" });
    await controller.navigateAsync("http://192.168.1.20/");

    await controller.reloadAsync();

    expect([controller.status.state, view.openedLocal, view.led]).toEqual([PaneState.Refused, [], []]);
  });

  it("loads the page's address again on reload after a refused navigation left the page crashed under the refusal", async () => {
    const { surface, view, controller } = open();
    surface.script("https://one.example/", { kind: "load", title: "One" });
    surface.script("https://refused.example/", { kind: "refuse" });
    await controller.navigateAsync("https://one.example/");
    view.crash();
    await controller.navigateAsync("https://refused.example/");
    expect([controller.status.state, controller.status.url]).toEqual([PaneState.Refused, "https://one.example/"]);

    expect(await controller.reloadAsync()).toEqual(WebViewValues.started);

    expect([controller.status.state, controller.status.url, controller.status.title]).toEqual([PaneState.Loaded, "https://one.example/", "One"]);
    expect(view.calls).toEqual(["navigate https://one.example/", "navigate https://refused.example/", "reload", "navigate https://one.example/"]);
  });

  it("waits before the person goes back, forward or reloads until the tab may open any site again", async () => {
    const view: FakeWebView = new FakeWebViews().open("links");
    const held: PromiseWithResolvers<void>[] = [];
    const controller: PaneController = new PaneController(view, () => true, () => {
      const waiting: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      held.push(waiting);
      return waiting.promise;
    });
    const before: number[] = [];
    for (const go of [() => controller.goBackAsync(), () => controller.goForwardAsync(), () => controller.reloadAsync()]) {
      const going: Promise<unknown> = go();
      before.push(view.calls.length);
      held.at(-1)?.resolve();
      await going;
    }

    expect([before, view.calls]).toEqual([[0, 1, 2], ["back", "forward", "reload"]]);
  });

  it("keeps a tab that came back on its list through Back and Forward, until the person reloads it or types an address", async () => {
    const counts: number[] = [];
    for (const step of [(t: PaneController) => t.reloadAsync(), (t: PaneController) => t.navigateAsync("https://one.example/", true)]) {
      let resumes: number = 0;
      const controller: PaneController = new PaneController(new FakeWebViews().open("links"), () => true, () => {
        resumes += 1;
        return null;
      });
      controller.bringBack("https://one.example/");
      await controller.navigateAsync("https://one.example/");
      await controller.goBackAsync();
      await controller.goForwardAsync();
      counts.push(resumes);
      await step(controller);
      const stepped: number = resumes;
      await controller.goBackAsync();
      counts.push(resumes - stepped);
    }

    expect(counts).toEqual([0, 1, 0, 1]);
  });

  it("says that the list refused Back and Forward in a tab still held after a restart, until the person's own step", async () => {
    const surface: FakeWebViews = new FakeWebViews();
    const controller: PaneController = new PaneController(surface.open("links"), () => true);
    controller.bringBack("https://one.example/");
    const said: (readonly [string | null, RefusalCause])[] = [];
    for (const isAsked of [false, true]) {
      surface.script("https://one.example/", { kind: "load", title: "One" });
      await controller.navigateAsync("https://one.example/");
      await controller.navigateAsync("https://two.example/", isAsked);
      surface.script("https://one.example/", { kind: "refuse" });
      await controller.goBackAsync();
      said.push([controller.status.refusedOrigin, controller.status.refusalCause]);
    }

    expect(said).toEqual([["https://one.example", RefusalCause.Sites], ["https://one.example", RefusalCause.Address]]);
  });

  it("gives each refusal its cause by whether the pane keeps to its workspace's sites as it comes", async () => {
    const surface: FakeWebViews = new FakeWebViews();
    const view: FakeWebView = surface.open("links");
    let keepsToList: boolean = false;
    const controller: PaneController = new PaneController(view, () => keepsToList);
    surface.script("https://refused.example/", { kind: "refuse" });
    const causes: string[] = [];
    for (const isListed of [false, true]) {
      keepsToList = isListed;
      view.emit(new ViewRefusalEvent("https://refused.example/", "https://refused.example", false));
      causes.push(controller.status.refusalCause);
      await controller.navigateAsync("https://refused.example/");
      causes.push(controller.status.refusalCause);
    }
    keepsToList = false;
    await controller.navigateAsync("https://one.example/");
    await controller.navigateAsync("https://two.example/");
    surface.script("https://one.example/", { kind: "refuse" });
    await controller.goBackAsync();
    causes.push(controller.status.refusalCause);

    expect(causes).toEqual([RefusalCause.Name, RefusalCause.Name, RefusalCause.Sites, RefusalCause.Address, RefusalCause.Name]);
  });

  it("asks for a failed page's form once its view shows, and ends with the answer, the page's load or a question that can't show there either", async () => {
    const { surface, view, controller } = open();
    surface.script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
    await controller.navigateAsync("https://gone.example/");
    view.holdsForm = true;
    const asked: boolean[] = [];
    controller.onChange(() => asked.push(controller.asksForm));

    await controller.askFormAsync();
    expect([asked, view.calls.filter(t => t === "reload")]).toEqual([[], []]);
    await controller.reloadAsync();
    controller.endFormQuestion();
    view.emitOther(WebViewEventKind.RequestRefused, { request: "box", origin: "https://gone.example" });
    expect([asked, controller.asksForm, controller.status.state, view.formQuestions]).toEqual([[true], true, PaneState.Failed, 0]);
    view.show();
    await controller.askFormAsync();
    await controller.askFormAsync();
    expect([controller.asksForm, view.formQuestions]).toEqual([true, 1]);
    controller.endFormQuestion();
    controller.endFormQuestion();
    expect(asked).toEqual([true, false]);

    view.hide();
    await controller.reloadAsync();
    await controller.askFormAsync();
    expect([asked, controller.asksForm]).toEqual([[true, false, true, false], false]);

    await controller.reloadAsync();
    view.emit(new ViewStateEvent("https://gone.example/", "", true, false, false));
    expect([controller.asksForm, controller.status.state]).toEqual([false, PaneState.Loading]);
  });

  it("ends the question for a form when Noldova Desktop doesn't start it", async () => {
    const { surface, view, controller } = open();
    surface.script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
    await controller.navigateAsync("https://gone.example/");
    view.holdsForm = true;
    await controller.reloadAsync();
    view.holdsForm = false;

    await controller.askFormAsync();

    expect([controller.asksForm, controller.status.state]).toEqual([false, PaneState.Failed]);
  });

  it("shows no late refusal of a form's question once the person went to another address", async () => {
    const { surface, view, controller } = open();
    surface.script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
    surface.script("https://newer.example/", { kind: "refuse" });
    await controller.navigateAsync("https://gone.example/");
    view.holdsForm = true;
    await controller.reloadAsync();
    const answer: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
    vi.spyOn(view, "reloadAsync").mockReturnValueOnce(answer.promise);
    const asking: Promise<void> = controller.askFormAsync();
    await controller.navigateAsync("https://newer.example/");
    answer.resolve(WebViewValues.refused("https://gone.example"));
    await asking;

    expect([controller.asksForm, controller.status.refusedOrigin]).toEqual([false, "https://newer.example"]);
  });

  it("ends the question for a form when it can't be asked, and asks again after the next try", async () => {
    const { surface, view, controller } = open();
    surface.script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
    await controller.navigateAsync("https://gone.example/");
    view.holdsForm = true;
    await controller.reloadAsync();
    const failure: Error = new Error("Gone.");
    vi.spyOn(view, "reloadAsync").mockRejectedValueOnce(failure);

    await expect(controller.askFormAsync()).rejects.toBe(failure);

    expect([controller.asksForm, controller.status.state]).toEqual([false, PaneState.Failed]);
    await controller.reloadAsync();
    view.show();
    await controller.askFormAsync();
    expect([controller.asksForm, view.formQuestions]).toEqual([true, 1]);
  });

  it("takes a box a shown page couldn't open for no question of its own", async () => {
    const { view, controller } = open();
    await controller.navigateAsync("https://one.example/");

    view.emitOther(WebViewEventKind.RequestRefused, { request: "box", origin: "https://one.example" });

    expect([controller.asksForm, controller.status.state]).toEqual([false, PaneState.Loaded]);
  });

  it("reloads a crashed page with no address through the view, which has nothing to reload", async () => {
    const { view, controller } = open();
    view.crash();

    expect(await controller.reloadAsync()).toEqual(WebViewValues.noHistory);

    expect(view.calls).toEqual(["reload"]);
  });

  it("keeps a page's own refused navigation shown through its load, and clears it for the person's reload, whose load starts before its answer", async () => {
    const { view, controller } = open();
    await controller.navigateAsync("https://one.example/");
    view.emit(new ViewRefusalEvent("https://refused.example/a", "https://refused.example", false));
    view.emit(new ViewStateEvent("https://one.example/", "", true, false, false));
    view.emit(new ViewStateEvent("https://one.example/", "", false, false, false));
    expect([controller.status.state, controller.status.refusedOrigin]).toEqual([PaneState.Refused, "https://refused.example"]);
    view.emit(new ViewRefusalEvent("https://refused.example/a", "https://refused.example", false));

    expect(await controller.reloadAsync()).toEqual(WebViewValues.started);
    expect([controller.status.state, controller.status.refusedOrigin]).toEqual([PaneState.Loaded, null]);
  });

  it("asks its listeners about a refused redirect first, and shows neither refusal nor the cancel's failure for one a listener takes on", async () => {
    const { surface, view, controller } = open();
    surface.script("https://old.example/", { kind: "redirect", to: "https://new.example/", title: "", isRefused: true });
    const asked: string[] = [];
    const states: string[] = [];
    controller.onChange(t => states.push(t.state));
    const stop = controller.onRefusedRedirect(t => asked.push(`${t.address} ${t.origin}`) > 0);

    await controller.navigateAsync("https://old.example/");

    expect([asked, states, controller.status.refusedOrigin, controller.status.failureReason]).toEqual([["https://new.example/ https://new.example"], [PaneState.Loading, PaneState.Loaded], null, null]);
    stop();
    await controller.navigateAsync("https://old.example/");

    expect([asked.length, controller.status.state, controller.status.refusedOrigin, controller.status.failureReason]).toEqual([1, PaneState.Refused, "https://new.example", null]);
    view.emit(new ViewLoadFailureEvent("https://new.example/", -105, "ERR_NAME_NOT_RESOLVED"));
    expect([controller.status.state, controller.status.failureReason]).toEqual([PaneState.Failed, "ERR_NAME_NOT_RESOLVED"]);
  });

  it.each([["the redirect is left", false], ["the person stops", true]])("isn't empty while a listener goes on where its first address leads, and is once %s", async (_when, isStopped) => {
    const { surface, controller } = open();
    surface.script("https://old.example/", { kind: "redirect", to: "https://new.example/", title: "", isRefused: true });
    const states: string[] = [];
    controller.onChange(t => states.push(t.state));
    controller.onRefusedRedirect(() => true);

    await controller.navigateAsync("https://old.example/");
    const between: readonly string[] = [...states];
    if (isStopped)
      await controller.stopAsync();
    else
      controller.leaveRedirect();
    controller.leaveRedirect();

    expect([between, states]).toEqual([[PaneState.Loading, PaneState.Loaded], [PaneState.Loading, PaneState.Loaded, PaneState.Empty]]);
  });

  it("isn't empty when the load that led on ends only after the next one started, and is when the next one brings no page", async () => {
    const { surface, view, controller } = open();
    surface.script("https://new.example/", { kind: "unheard" });
    controller.onRefusedRedirect(() => true);
    const states: string[] = [];
    controller.onChange(t => states.push(t.state));
    const tell = (isLoading: boolean): void => view.emit(new ViewStateEvent("about:blank", "", isLoading, false, false));

    tell(true);
    view.emit(new ViewRefusalEvent("https://new.example/", "https://new.example", true));
    await controller.navigateAsync("https://new.example/");
    for (const isLoading of [false, true, false])
      tell(isLoading);

    expect(states).toEqual([PaneState.Loading, PaneState.Loaded, PaneState.Loading, PaneState.Empty]);
  });

  it("is empty at the end of its first load when the redirect was left before that end came", () => {
    const { view, controller } = open();
    controller.onRefusedRedirect(() => true);

    view.emit(new ViewStateEvent("about:blank", "", true, false, false));
    view.emit(new ViewRefusalEvent("https://new.example/", "https://new.example", true));
    controller.leaveRedirect();
    view.emit(new ViewStateEvent("about:blank", "", false, false, false));

    expect(controller.status.state).toBe(PaneState.Empty);
  });

  it("tells of no change when a redirect is left once the pane closed", async () => {
    const { surface, controller } = open();
    surface.script("https://old.example/", { kind: "redirect", to: "https://new.example/", title: "", isRefused: true });
    controller.onRefusedRedirect(() => true);
    await controller.navigateAsync("https://old.example/");
    controller.close();
    const last: PaneStatus = controller.status;

    controller.leaveRedirect();

    expect(controller.status).toBe(last);
  });

  it("asks its listeners about a refused navigation the person's click started first, and shows no refusal for one a listener takes on", () => {
    const { view, controller } = open();
    const asked: string[] = [];
    const stop = controller.onRefusedPress(t => asked.push(t.address) > 0);

    view.emit(new ViewRefusalEvent("https://new.example/", "https://new.example", false, true));
    const taken: string | null = controller.status.refusedOrigin;
    stop();
    view.emit(new ViewRefusalEvent("https://new.example/", "https://new.example", false, true));

    expect([asked, taken, controller.status.state, controller.status.refusedOrigin]).toEqual([["https://new.example/"], null, PaneState.Refused, "https://new.example"]);
  });

  it("shows the not-allowed page for an origin it is told was refused, and nothing once closed or without a view", async () => {
    const { controller } = open();
    await controller.navigateAsync("https://one.example/");

    controller.refuseNavigation("https://refused.example");
    expect([controller.status.state, controller.status.refusedOrigin, controller.status.url]).toEqual([PaneState.Refused, "https://refused.example", "https://one.example/"]);
    controller.close();
    controller.refuseNavigation("https://other.example");
    const unavailable = new PaneController(null);
    unavailable.refuseNavigation("https://other.example");

    expect([controller.status.refusedOrigin, unavailable.status]).toEqual(["https://refused.example", PaneStatus.unavailable]);
  });

  it("names a refused address whose origin is opaque when it navigates there or reloads it, and the origin alone when it goes back, and the address it is told", async () => {
    const { surface, controller } = open();
    const refusedOrigins: (string | null)[] = [];
    surface.script("about:srcdoc", { kind: "refuse" });
    await controller.navigateAsync("about:srcdoc");
    refusedOrigins.push(controller.status.refusedOrigin);
    await controller.navigateAsync("data:text/html,one");
    await controller.navigateAsync("https://two.example/");
    surface.script("data:text/html,one", { kind: "refuse" });
    await controller.goBackAsync();
    refusedOrigins.push(controller.status.refusedOrigin);
    await controller.navigateAsync("data:text/html,three");
    surface.script("data:text/html,three", { kind: "refuse" });
    await controller.reloadAsync();
    refusedOrigins.push(controller.status.refusedOrigin);
    controller.refuseNavigation("null", "about:srcdoc");
    refusedOrigins.push(controller.status.refusedOrigin);

    expect(refusedOrigins).toEqual(["about:srcdoc", "null", "data:text/html,three", "about:srcdoc"]);
  });

  it("follows no navigation once closed or without a view, and tells no listener", async () => {
    const { controller } = open();
    await controller.navigateAsync("https://one.example/");
    const before: PaneStatus = controller.status;
    const unavailable = new PaneController(null);
    const states: string[] = [];
    unavailable.onChange(t => states.push(t.state));

    controller.close();
    controller.followNavigation();
    unavailable.followNavigation();

    expect([controller.status, unavailable.status, states]).toEqual([before, PaneStatus.unavailable, []]);
  });

  it("is unavailable once the host closes the view, tells its listeners, and refuses to navigate", async () => {
    const { view, controller } = open();
    const states: string[] = [];
    controller.onChange(t => states.push(t.state));

    view.emit(new ViewCloseEvent());

    expect(controller.status).toBe(PaneStatus.unavailable);
    expect(states).toEqual([PaneState.Unavailable]);
    await expect(controller.navigateAsync("https://one.example/")).rejects.toBeInstanceOf(PaneUnavailableException);
    expect(view.calls).toEqual([]);
  });

  it("tells nothing for an event or an answer that changes nothing shown", async () => {
    const { surface, view, controller } = open();
    surface.script("https://refused.example/", { kind: "refuse" });
    await controller.navigateAsync("https://refused.example/");
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));

    view.emitOther(WebViewEventKind.Opened, { pane: view.pane.toJson(), profileKey: view.profileKey });
    view.emit(new ViewProfileClearedEvent("workspace-1"));
    await controller.navigateAsync("https://refused.example/");
    controller.dismissRequest();

    expect(controller.status.state).toBe(PaneState.Refused);
    expect(statuses).toEqual([]);
  });

  it("keeps a refused request until it is dismissed, and tells each change", () => {
    const { view, controller } = open();
    const requests: (string | null)[] = [];
    controller.onChange(t => requests.push(t.refusedRequest));

    view.emit(new ViewRequestRefusalEvent(RefusedRequest.NewWindow, "https://one.example"));
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.NewWindow, "https://one.example"));
    controller.dismissRequest();

    expect([requests, controller.status.refusedRequest]).toEqual([[RefusedRequest.NewWindow, null], null]);
  });

  it("keeps a typed address's refusal until it is dismissed or a load starts, and tells each change", async () => {
    const { controller } = open();
    const reasons: (string | null)[] = [];
    controller.onChange(t => reasons.push(t.refusedAddress));

    controller.refuseAddress(TypedAddressRefusal.NotAnAddress);
    controller.refuseAddress(TypedAddressRefusal.NotAnAddress);
    controller.dismissAddress();
    controller.dismissAddress();
    controller.refuseAddress(TypedAddressRefusal.Local);
    await controller.navigateAsync("https://one.example/");

    expect(reasons).toEqual(["NotAnAddress", null, "Local", null, null]);
  });

  it("tells each new window the page asks for to its listeners, and changes nothing shown, until they stop listening or it closes", () => {
    const { view, controller } = open();
    const statuses: PaneStatus[] = [];
    const heard: string[] = [];
    controller.onChange(t => statuses.push(t));
    const stop = controller.onNewWindow(t => heard.push(`${t.address} ${t.hadRecentInput}`));
    controller.onNewWindow(t => heard.push(`also ${t.address}`));

    view.emit(new ViewNewWindowEvent("https://two.example/", true, null));
    stop();
    view.emit(new ViewNewWindowEvent("https://three.example/", false, null));
    controller.close();
    view.emit(new ViewNewWindowEvent("https://four.example/", false, null));

    expect([heard, statuses]).toEqual([["https://two.example/ true", "also https://two.example/", "also https://three.example/"], []]);
  });

  it("tells each key listener of the pane's keys pressed in the page, without a change of status, until it stops listening or the controller closes", () => {
    const { controller, view } = open();
    const statuses: PaneStatus[] = [];
    const heard: string[] = [];
    controller.onChange(t => statuses.push(t));
    const stop = controller.onKey(t => heard.push(t.name));
    controller.onKey(t => heard.push(`also ${t.name}`));

    view.emit(new ViewKeyEvent("reload"));
    stop();
    view.emit(new ViewKeyEvent("newPage"));
    controller.close();
    view.emit(new ViewKeyEvent("reload"));

    expect([heard, statuses]).toEqual([["reload", "also reload", "also newPage"], []]);
  });

  it("tells each history listener when the person asks for the page before or after, without a move or a change of status, until it stops listening or the controller closes", () => {
    const { controller, view } = open();
    const statuses: PaneStatus[] = [];
    const heard: string[] = [];
    controller.onChange(t => statuses.push(t));
    const stop = controller.onHistory(t => heard.push(t.action));
    controller.onHistory(t => heard.push(`also ${t.action}`));

    view.emit(new ViewHistoryEvent(WebViewAction.Back));
    stop();
    view.emit(new ViewHistoryEvent(WebViewAction.Forward));
    controller.close();
    view.emit(new ViewHistoryEvent(WebViewAction.Back));

    expect([heard, statuses, view.calls.filter(t => t === "back" || t === "forward")]).toEqual([["Back", "also Back", "also Forward"], [], []]);
  });

  it("offers a pop-up in its status and tells each change, and offers none once closed or without a view", () => {
    const { controller } = open();
    const unavailable: PaneController = new PaneController(null);
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));

    controller.offerPopup("https://ads.example/", "https://one.example");
    controller.close();
    controller.offerPopup("https://other.example/", null);
    unavailable.offerPopup("https://ads.example/", null);

    expect([statuses.map(t => t.popup), unavailable.status]).toStrictEqual([[new PopupOffer("https://ads.example/", "https://one.example")], PaneStatus.unavailable]);
  });

  it("drops a pop-up once the person opens it, keeping a refused request's notice, and says nothing when it has none", () => {
    const { controller, view } = open();
    const statuses: PaneStatus[] = [];
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    controller.offerPopup("https://ads.example/", null);
    controller.onChange(t => statuses.push(t));

    controller.dismissPopup();
    controller.dismissPopup();

    expect(statuses.map(t => [t.popup, t.refusedRequest])).toEqual([[null, RefusedRequest.Download]]);
  });

  it("says a request got nothing in its status, beside a pop-up, once, and says nothing once closed or without a view", () => {
    const { controller } = open();
    const unavailable: PaneController = new PaneController(null);
    const statuses: PaneStatus[] = [];
    controller.offerPopup("https://ads.example/", null);
    controller.onChange(t => statuses.push(t));

    controller.refuseRequest(RefusedRequest.NewWindow);
    controller.refuseRequest(RefusedRequest.NewWindow);
    controller.refuseRequest(RefusedRequest.NewWindow, "https://status.example/");
    controller.close();
    controller.refuseRequest(RefusedRequest.Download);
    unavailable.refuseRequest(RefusedRequest.NewWindow);

    expect([statuses.map(t => [t.refusedRequest, t.refusedTarget, t.popup]), unavailable.status])
      .toEqual([[[RefusedRequest.NewWindow, null, new PopupOffer("https://ads.example/", null)], [RefusedRequest.NewWindow, "https://status.example/",
        new PopupOffer("https://ads.example/", null)]], PaneStatus.unavailable]);
  });

  it("refuses no typed address once closed or without a view", () => {
    const { controller } = open();
    const unavailable: PaneController = new PaneController(null);
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));

    controller.close();
    controller.refuseAddress(TypedAddressRefusal.NotWeb);
    unavailable.refuseAddress(TypedAddressRefusal.NotWeb);

    expect([statuses, controller.status.refusedAddress, unavailable.status]).toEqual([[], null, PaneStatus.unavailable]);
  });

  it("passes on a call the view refuses", async () => {
    const { view, controller } = open();
    view.failNextCall(new Error("The host refused."));

    await expect(controller.navigateAsync("https://one.example/")).rejects.toThrow("The host refused.");
  });

  it("stops telling a listener that unsubscribed", async () => {
    const { controller } = open();
    const statuses: PaneStatus[] = [];
    const unsubscribe: () => void = controller.onChange(t => statuses.push(t));

    unsubscribe();
    await controller.navigateAsync("https://one.example/");

    expect(statuses).toEqual([]);
  });

  it("closes the view once, and then follows and tells nothing more", async () => {
    const { surface, view, controller } = open();
    surface.script("https://refused.example/", { kind: "refuse" });
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));
    const answer: Promise<unknown> = controller.navigateAsync("https://refused.example/");

    controller.close();
    controller.close();
    view.emit(new ViewCrashEvent());
    await answer;

    expect(view.isClosed).toBe(true);
    expect(view.calls).toEqual(["navigate https://refused.example/", "close"]);
    expect(controller.status.state).toBe(PaneState.Empty);
    expect(statuses).toEqual([]);
  });

  it("opens the view's developer tools, closes them while they are open, also when the person opened them from the page's menu, and changes no status", async () => {
    const { controller, view } = open();
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));

    await controller.toggleDeveloperToolsAsync();
    await controller.toggleDeveloperToolsAsync();
    view.hasDeveloperTools = true;
    await controller.toggleDeveloperToolsAsync();

    expect([view.calls, statuses]).toEqual([["openDeveloperTools", "closeDeveloperTools", "closeDeveloperTools"], []]);
  });

  it("starts at 100% and steps the view's zoom in, out and back, telling each zoom listener once of each change, without a change of status", async () => {
    const { controller, view } = open();
    const statuses: PaneStatus[] = [];
    const heard: number[] = [];
    controller.onChange(t => statuses.push(t));
    const stop = controller.onZoom(t => heard.push(t));
    const factor = controller.zoom;

    const answers: number[] = [await controller.zoomInAsync(), await controller.zoomInAsync(), await controller.zoomOutAsync(), await controller.resetZoomAsync(), await controller.resetZoomAsync()];
    stop();
    await controller.zoomOutAsync();

    expect([factor, answers, heard, controller.zoom, view.calls, statuses])
      .toEqual([1, [1.1, 1.25, 1.1, 1, 1], [1.1, 1.25, 1.1, 1], 0.9, ["zoomIn", "zoomIn", "zoomOut", "setZoom 1", "setZoom 1", "zoomOut"], []]);
  });

  it("starts at the zoom from Settings and resets to it, follows it as it changes, and leaves a page the person zoomed alone", async () => {
    const { controller, view } = open();

    await controller.useZoomsAsync(new WebViewZooms(1.25));
    const started: number = controller.zoom;
    await controller.useZoomsAsync(new WebViewZooms(1.5));
    const followed: number = controller.zoom;
    await controller.zoomInAsync();
    const zoomed: number = controller.zoom;
    await controller.useZoomsAsync(new WebViewZooms(0.9));
    const kept: number = controller.zoom;
    const reset: number = await controller.resetZoomAsync();
    await controller.useZoomsAsync(new WebViewZooms(0.9));

    expect([started, followed, kept, reset, controller.defaultZoom, view.calls]).toEqual([1.25, 1.5, zoomed, 0.9, 0.9, ["setZoom 1.25", "setZoom 1.5", "zoomIn", "setZoom 0.9"]]);
  });

  it("keeps a page the person zoomed by a key or the toolbar as it is, also once the setting reaches the same zoom and moves on", async () => {
    const [keyed, pressed] = [open(), open()];
    keyed.view.emitOther(WebViewEventKind.Zoom, { factor: 1.25 });
    await pressed.controller.zoomInAsync();
    await pressed.controller.zoomInAsync();

    for (const { controller } of [keyed, pressed]) {
      await controller.useZoomsAsync(new WebViewZooms(1.25));
      await controller.useZoomsAsync(new WebViewZooms(1.5));
    }

    expect([keyed.controller.zoom, pressed.controller.zoom, keyed.view.calls, pressed.view.calls]).toEqual([1.25, 1.25, [], ["zoomIn", "zoomIn"]]);
    await keyed.controller.resetZoomAsync();
    await keyed.controller.useZoomsAsync(new WebViewZooms(0.9));
    expect(keyed.controller.zoom).toBe(0.9);
  });

  it("follows the setting changed again before the page answered, and after a change the page didn't take", async () => {
    const { controller, view } = open();
    await Promise.all([controller.useZoomsAsync(new WebViewZooms(1.25)), controller.useZoomsAsync(new WebViewZooms(1.5)), controller.useZoomsAsync(new WebViewZooms(1))]);
    const atOnce: number = controller.zoom;
    const calls: readonly string[] = [...view.calls];
    view.failNextCall(new Error("gone"));
    await expect(controller.useZoomsAsync(new WebViewZooms(1.25))).rejects.toThrow("gone");
    await controller.useZoomsAsync(new WebViewZooms(1.5));

    expect([atOnce, calls, controller.zoom]).toEqual([1, ["setZoom 1.25", "setZoom 1.5", "setZoom 1"], 1.5]);
  });

  it("gives the view the zooms of sites, shows a page at its site's or the usual one, and tells the site the person zoomed, but not the zoom its site brought", async () => {
    const { controller, view } = open();
    const zoomed: (readonly [string, number | null])[] = [];
    const stop: () => void = controller.onSiteZoom((host, zoom) => zoomed.push([host, zoom]));
    view.emit(new ViewStateEvent("https://docs.example:8443/", "Docs", false, false, false));
    const zooms: WebViewZooms = new WebViewZooms(1.1, new Map([["docs.example", 1.5]]));

    await controller.useZoomsAsync(zooms);
    const own: number = controller.zoom;
    view.emit(new ViewStateEvent("https://other.example/", "Other", false, false, false));
    view.emit(new ViewZoomEvent(1.1, true));
    view.emit(new ViewZoomEvent(1.25));
    view.emit(new ViewZoomEvent(1.1));
    await controller.zoomInAsync();
    const reset: number = await controller.resetZoomAsync();
    stop();
    view.emit(new ViewZoomEvent(2));

    expect([own, reset, view.zooms]).toEqual([1.5, 1.1, [zooms]]);
    expect(zoomed).toEqual([["other.example", 1.25], ["other.example", null], ["other.example", 1.25], ["other.example", null]]);
  });

  it("takes another default zoom alone, and keeps the zooms of sites", async () => {
    const { controller, view } = open();
    const hosts: ReadonlyMap<string, number> = new Map([["docs.example", 1.5]]);
    await controller.useZoomsAsync(new WebViewZooms(1, hosts));

    await controller.useZoomAsync(1.25);
    const usual: unknown[] = [controller.zoom, controller.defaultZoom, controller.canResetZoom];
    view.emit(new ViewStateEvent("https://docs.example/", "Docs", false, false, false));
    await controller.useZoomAsync(1.5);

    expect([usual, controller.zoom, controller.canResetZoom, view.zooms.at(-1)]).toEqual([[1.25, 1.25, false], 1.5, true, new WebViewZooms(1.5, hosts)]);
  });

  it("keeps the zoom a page has once its site's isn't remembered any more, and takes the site's again after", async () => {
    const [kept, usual] = [open(), open()];
    const zooms: WebViewZooms = new WebViewZooms(1, new Map([["docs.example", 1.5]]));
    const zoomed: string[] = [];
    for (const { controller, view } of [kept, usual])
      controller.onSiteZoom(t => zoomed.push(`${view.id} ${t}`));
    kept.view.emit(new ViewStateEvent("https://docs.example/", "Docs", false, false, false));
    usual.view.emit(new ViewStateEvent("https://other.example/", "Other", false, false, false));

    for (const { controller } of [kept, usual]) {
      await controller.useZoomsAsync(zooms);
      await controller.useZoomsAsync(new WebViewZooms(1.25));
    }
    const without: number[] = [kept.controller.zoom, usual.controller.zoom];
    kept.view.emit(new ViewZoomEvent(2));
    for (const { controller } of [kept, usual])
      await controller.useZoomsAsync(zooms);

    expect([without, kept.controller.zoom, usual.controller.zoom, zoomed]).toEqual([[1.5, 1.25], 1.5, 1, []]);
  });

  it("tells no site for a page that has none, and takes the zoom of the site that came while the one before it was being set", async () => {
    const { controller, view } = open();
    const zoomed: string[] = [];
    controller.onSiteZoom(t => zoomed.push(t));
    const zooms: WebViewZooms = new WebViewZooms(1, new Map([["docs.example", 1.5], ["other.example", 2]]));
    await controller.useZoomsAsync(new WebViewZooms(1, new Map()));
    view.emit(new ViewZoomEvent(1.1));
    view.emit(new ViewStateEvent("https://docs.example/", "Docs", false, false, false));

    const taking: Promise<void> = controller.useZoomsAsync(zooms);
    view.emit(new ViewStateEvent("https://other.example/", "Other", false, false, false));
    await taking;

    expect([zoomed, controller.zoom, view.calls.filter(t => t.startsWith("setZoom "))]).toEqual([[], 2, ["setZoom 1.5", "setZoom 2"]]);
  });

  it("sets no zoom for a page without a view or one that closed", async () => {
    const { controller, view } = open();
    controller.close();
    const bare: PaneController = new PaneController(null);

    await controller.useZoomsAsync(new WebViewZooms(1.25));
    await bare.useZoomsAsync(new WebViewZooms(1.25));

    expect([view.calls.filter(t => t.startsWith("setZoom")), bare.zoom]).toEqual([[], 1]);
  });

  it("searches the view's page, moves through its matches and ends the search, answering what the view found, without a change of status", async () => {
    const { controller, view } = open();
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));
    let next: IWebViewFound = FakeWebView.found(1, 3);
    view.findAnswer = () => Promise.resolve(next);

    const first: IWebViewFound = await controller.findAsync("plan");
    next = FakeWebView.found(2, 3);
    const second: IWebViewFound = await controller.findNextAsync();
    next = FakeWebView.found(1, 3);
    const third: IWebViewFound = await controller.findPreviousAsync();
    controller.endFind();

    expect([first, second, third, view.calls, statuses])
      .toEqual([FakeWebView.found(1, 3), FakeWebView.found(2, 3), FakeWebView.found(1, 3), ["find plan", "findNext", "findPrevious", "endFind"], []]);
  });

  it("tells each step the person zooms by, also one that changes nothing at a limit, which it tells no site and no zoom listener, and no zoom it sets itself, until it stops or closes", async () => {
    const view: FakeWebView = new FakeWebViews().open("workspace-1");
    const controller: PaneController = new PaneController(view);
    const [steps, zooms, sites]: [number[], number[], unknown[]] = [[], [], []];
    const stop: () => void = controller.onPersonZoom(t => steps.push(t));
    controller.onZoom(t => zooms.push(t));
    controller.onSiteZoom((host, zoom) => sites.push([host, zoom]));
    view.emit(new ViewStateEvent("https://docs.example/", "Docs", false, false, false));
    await controller.useZoomsAsync(new WebViewZooms(1.1, new Map([["docs.example", 1.5]])));
    view.emit(new ViewZoomEvent(2, true));
    view.emit(new ViewZoomEvent(2, true));
    const before: readonly number[] = [...steps];

    view.emit(new ViewZoomEvent(5));
    view.emit(new ViewZoomEvent(5));
    await controller.zoomOutAsync();
    await controller.resetZoomAsync();
    stop();
    view.emit(new ViewZoomEvent(3));
    controller.onPersonZoom(t => steps.push(t));
    controller.close();
    view.emit(new ViewZoomEvent(4));

    expect([before, steps, zooms]).toEqual([[], [5, 5, 4, 1.1], [1.5, 2, 5, 4, 1.1, 3]]);
    expect(sites).toEqual([["docs.example", 5], ["docs.example", 4], ["docs.example", null], ["docs.example", 3]]);
  });

  it("tells each link the person presses before its load, and no other load, until it stops or closes", () => {
    const view: FakeWebView = new FakeWebViews().open("workspace-1");
    const controller: PaneController = new PaneController(view);
    const states: PaneState[] = [];
    const stop: () => void = controller.onLinkPress(() => states.push(controller.status.state));
    const press = (): void => view.emitOther(WebViewEventKind.LinkPressed, { address: "https://two.example/" });
    view.emit(new ViewStateEvent("https://one.example/", "One", true, false, false));
    view.emit(new ViewStateEvent("https://one.example/", "One", false, false, false));

    press();
    view.emit(new ViewStateEvent("https://two.example/", "", true, true, false));
    stop();
    press();
    controller.onLinkPress(() => states.push(controller.status.state));
    controller.close();
    press();

    expect(states).toEqual([PaneState.Loaded]);
  });

  it("tells no step for a view's word of the zoom the controller itself sets, as it was already", async () => {
    const view: FakeWebView = new FakeWebViews().open("workspace-1");
    const controller: PaneController = new PaneController(view);
    const steps: number[] = [];
    controller.onPersonZoom(t => steps.push(t));

    const restoring: Promise<void> = controller.restoreZoomAsync(1);
    view.emit(new ViewZoomEvent(1));
    await restoring;

    expect(steps).toEqual([]);
  });

  it("follows the zoom the person sets by Noldova Desktop's keys or wheel through the view's Zoom event, until it closes", () => {
    const { controller, view } = open();
    const heard: number[] = [];
    controller.onZoom(t => heard.push(t));

    view.emit(new ViewZoomEvent(1.5));
    view.emit(new ViewZoomEvent(1.5));
    view.emit(new ViewZoomEvent(0.25));
    controller.close();
    view.emit(new ViewZoomEvent(2));

    expect([heard, controller.zoom, controller.status.state]).toEqual([[1.5, 0.25], 0.25, PaneState.Empty]);
  });

  it("follows the page's icon through the view's Favicon event, without a change of status, until it closes", () => {
    const icon: string = "data:image/png;base64,iVBORw0KGgo=";
    const { controller, view } = open();
    const heard: (string | null)[] = [];
    controller.onFavicon(t => heard.push(t));
    const first: string | null = controller.favicon;

    view.emit(new ViewFaviconEvent(icon));
    view.emit(new ViewFaviconEvent(icon));
    controller.close();
    view.emit(new ViewFaviconEvent(null));

    expect([first, heard, controller.favicon, controller.status.state]).toEqual([null, [icon, icon], icon, PaneState.Empty]);
  });

  it("is unavailable without a view, and refuses to navigate, move, reload, stop, zoom or find, ending no search", async () => {
    const controller: PaneController = new PaneController(null);

    expect(controller.status).toBe(PaneStatus.unavailable);
    await expect(controller.navigateAsync("https://one.example/")).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.goBackAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.goForwardAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.reloadAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.stopAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.zoomInAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.zoomOutAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.resetZoomAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.toggleDeveloperToolsAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.findAsync("plan")).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.findNextAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.findPreviousAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    controller.endFind();
    expect([controller.status, controller.zoom]).toEqual([PaneStatus.unavailable, 1]);
  });

  it("refuses to navigate, move, reload, stop, zoom or find once closed, without calling the closed view", async () => {
    const { view, controller } = open();

    controller.close();

    await expect(controller.navigateAsync("https://one.example/")).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.goBackAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.goForwardAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.reloadAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.stopAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.zoomInAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.zoomOutAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.resetZoomAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.toggleDeveloperToolsAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.findAsync("plan")).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.findNextAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    await expect(controller.findPreviousAsync()).rejects.toBeInstanceOf(PaneUnavailableException);
    controller.endFind();
    expect(view.calls).toEqual(["close"]);
  });

  it("says the address the person entered from the start of its navigation until its page arrives, and never one a page led to", async () => {
    const { surface, view, controller } = open();
    await controller.navigateAsync("https://one.example/", true, false, false, "https://one.example/");
    const afterLoad: string | null = controller.loadingAddress;
    surface.script("https://two.example/", { kind: "awaited" });

    await controller.navigateAsync("https://two.example/");
    const led: string | null = controller.loadingAddress;
    await controller.stopAsync();
    const navigation = controller.navigateAsync("https://two.example/", true, false, false, "https://two.example/");
    const atStart: string | null = controller.loadingAddress;
    await navigation;
    const [awaited, shown] = [controller.loadingAddress, controller.status.url];
    view.emit(new ViewStateEvent("https://two.example/landing", "", true, true, false));

    expect([afterLoad, led, atStart, awaited, shown, controller.loadingAddress]).toEqual([null, null, "https://two.example/", "https://two.example/", "https://one.example/", null]);
  });

  it("says the entered address no more once the redirect it led to is left, and goes on saying one whose load no redirect ended", async () => {
    const { surface, view, controller } = open();
    surface.script("https://two.example/", { kind: "awaited" });
    controller.onRefusedRedirect(() => true);
    await controller.navigateAsync("https://one.example/");
    controller.leaveRedirect();
    await controller.navigateAsync("https://two.example/", true, false, false, "https://two.example/");
    controller.leaveRedirect();
    const loading: string | null = controller.loadingAddress;

    view.emit(new ViewRefusalEvent("https://www.two.example/", "https://www.two.example", true));
    const led: string | null = controller.loadingAddress;
    controller.leaveRedirect();

    expect([loading, led, controller.loadingAddress]).toEqual(["https://two.example/", "https://two.example/", null]);
  });

  it("says the entered address no more once its load ended without a page, was stopped, refused or failed to start, or another navigation began", async () => {
    const { surface, view, controller } = open();
    surface.script("https://two.example/", { kind: "awaited" });
    surface.script("https://refused.example/", { kind: "refuse" });
    surface.script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
    const enterAsync = async (url: string): Promise<string | null> => {
      await controller.navigateAsync(url, true, false, false, url);
      return controller.loadingAddress;
    };
    await controller.navigateAsync("https://one.example/");
    const said: (string | null)[] = [];
    const ends: (() => unknown)[] = [
      () => view.emit(new ViewStateEvent("https://one.example/", "", false, false, false)),
      () => controller.stopAsync(),
      () => view.emit(new ViewCrashEvent()),
      () => controller.navigateAsync("https://three.example/")
    ];
    for (const end of ends) {
      said.push(await enterAsync("https://two.example/"));
      await end();
      said.push(controller.loadingAddress);
      await controller.navigateAsync("https://one.example/");
    }
    const others: (string | null)[] = [await enterAsync("https://refused.example/"), await enterAsync("https://gone.example/")];
    view.failNextCall(new Error("The view is gone."));
    await expect(enterAsync("https://two.example/")).rejects.toThrow("The view is gone.");

    expect(said).toEqual(ends.flatMap(() => ["https://two.example/", null]));
    expect([...others, controller.loadingAddress]).toEqual([null, null, null]);
  });

  it("closes without a view, with nothing to tell", () => {
    const controller: PaneController = new PaneController(null);
    const statuses: PaneStatus[] = [];
    controller.onChange(t => statuses.push(t));

    controller.close();
    controller.close();

    expect(controller.status).toBe(PaneStatus.unavailable);
    expect(statuses).toEqual([]);
  });
});
