/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { AddressRefusal } from "../../../src/app/enums/address-refusal.ts";
import { EntryAnswer } from "../../../src/app/enums/entry-answer.ts";
import { EntryRowKind } from "../../../src/app/enums/entry-row-kind.ts";
import { PaneState } from "../../../src/app/enums/pane-state.ts";
import { PagesInactiveException } from "../../../src/app/exceptions/pages-inactive.exception.ts";
import { SearchTooLongException } from "../../../src/app/exceptions/search-too-long.exception.ts";
import { FieldEdit } from "../../../src/app/models/field-edit.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewFaviconEvent } from "../../../src/app/models/view-favicon-event.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../../../src/app/models/view-refusal-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { EntrySuggester } from "../../../src/app/services/entry-suggester.ts";
import { type FakeWebView, WebViewValues } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Pages for a search", () => {
  const RESULTS: string = "https://duckduckgo.com/?q=rust";
  let context: WindowContext;
  let pages: Pages;
  let opening: () => Promise<JsonValue>;

  async function openAsync(url: string | null, profileKey: string = "links"): Promise<PaneTab> {
    const tab: PaneTab | null = await pages.showAsync(pages.open(profileKey, url));
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    viewOf(tab).mount(document.createElement("div"));
    viewOf(tab).calls.length = 0;
    return tab;
  }

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  function requestsOf(method: string): JsonValue[] {
    return context.requests.filter(t => t.method === method).map(t => t.parameters);
  }

  // No toolbar closes it here, and its last edit still waits to ask for visits.
  function suggesterOf(tab: PaneTab): EntrySuggester {
    const suggester: EntrySuggester = pages.suggesterFor(tab);
    onTestFinished(() => suggester.close());
    return suggester;
  }

  function labelOf(tab: PaneTab): string | undefined {
    const suggester: EntrySuggester = suggesterOf(tab);
    suggester.type(new FieldEdit("rust", "insertText", "rust", false, true));
    return suggester.rows()[0]?.choice.label;
  }

  beforeEach(() => {
    context = new WindowContext();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    opening = () => Promise.resolve({ url: RESULTS, opensTab: false });
    context.answerRequest = (method, parameters) => method === BrowserMethods.openSearch ? opening()
      : method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "https://example.com" }) : declared(method, parameters);
    pages = new Pages(context);
  });

  it("searches in the person's own tab, and no site of it joins the ones agents may open", async () => {
    const tab: PaneTab = await openAsync(null);

    await pages.enterAsync(tab, " rust ");
    await vi.waitFor(() => expect(tab.controller.status.url).toBe(RESULTS));

    expect([viewOf(tab).calls, requestsOf(BrowserMethods.openSearch), requestsOf(BrowserMethods.allowTypedAddress), context.opened.length])
      .toEqual([[`navigate ${RESULTS}`], [{ text: "rust", instance: tab.id }], [], 1]);
  });

  it("says that the person pressed a result's link, in a new tab or in a tab held to its list, so an engine's address there joins nothing", async () => {
    const link: string = "https://www.bing.com/ck/a?u=x";
    const tab: PaneTab = await openAsync(null);

    viewOf(tab).emit(new ViewNewWindowEvent(link, true, null, true, true, true));
    await vi.waitFor(() => expect(context.opened.at(-1)?.title).toBe(link));
    viewOf(tab).emit(new ViewRefusalEvent(link, "https://www.bing.com", false, true));
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual([`navigate ${link}`]));

    expect(requestsOf(BrowserMethods.allowTypedAddress)).toEqual([{ profileKey: "links", url: link, isPressed: true }, { profileKey: "links", url: link, instance: tab.id, isPressed: true }]);
  });

  it("opens an address in the tab as typed, without a search", async () => {
    const tab: PaneTab = await openAsync(null, "workspace-1");

    expect(await pages.enterAsync(tab, "example.com")).toBe(EntryAnswer.Gone);
    expect([requestsOf(BrowserMethods.openSearch), viewOf(tab).calls]).toEqual([[], ["navigate https://example.com/"]]);
  });

  it("searches from an app's page in a new tab of the person's own right beside it, and leaves the page as it is", async () => {
    opening = () => Promise.resolve({ url: RESULTS, opensTab: true });
    const tab: PaneTab = await openAsync(null, "workspace-1");
    pages.open("workspace-1", "https://linked.example/", null, tab);

    const answer: EntryAnswer = await pages.searchAsync(tab, "rust");

    const opened = context.opened.at(-1);
    expect([answer, viewOf(tab).calls, opened?.after, opened?.activate]).toEqual([EntryAnswer.Left, [], tab.id, undefined]);
    const search: PaneTab | null = await pages.showAsync(opened?.instance ?? "");
    expect([search?.view?.profileKey, pages.takeFocus(opened?.instance ?? "", false), pages.takeFocus(opened?.instance ?? "", false)]).toEqual(["links", true, false]);
  });

  it("opens a new tab when an agent's call starts in the tab before the search does, and when Noldova Desktop refuses it there", async () => {
    const called: PaneTab = await openAsync(null);
    opening = () => {
      context.emit(BrowserEvents.pageActivity, { instance: called.id, activity: "a-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null,
        isHandedOver: false });
      return Promise.resolve({ url: RESULTS, opensTab: false });
    };
    const first: EntryAnswer = await pages.searchAsync(called, "rust");
    opening = () => Promise.resolve({ url: RESULTS, opensTab: false });
    context.views.script(RESULTS, { kind: "refuse" });
    const refused: PaneTab = await openAsync(null);
    const second: EntryAnswer = await pages.searchAsync(refused, "rust");

    expect([first, viewOf(called).calls, second, viewOf(refused).calls]).toEqual([EntryAnswer.Left, [], EntryAnswer.Left, [`navigate ${RESULTS}`]]);
    expect(context.opened.slice(-3).map(t => t.after)).toEqual([called.id, null, refused.id]);
  });

  it("says when the words are too long or the search fails, and passes the failure on", async () => {
    const tab: PaneTab = await openAsync(null);
    opening = () => Promise.resolve({ opensTab: false });

    expect([await pages.searchAsync(tab, "rust"), tab.controller.status.refusedAddress]).toEqual([EntryAnswer.Stayed, AddressRefusal.SearchTooLong]);
    const failure: RangeError = new RangeError("The runtime part is gone.");
    opening = () => Promise.reject(failure);
    await expect(pages.searchAsync(tab, "rust")).rejects.toBe(failure);
    expect(tab.controller.status.refusedAddress).toBe(AddressRefusal.SearchFailed);
  });

  it("goes nowhere once a later entry or the tab's close took the search's place", async () => {
    const tab: PaneTab = await openAsync(null);
    const answers: PromiseWithResolvers<JsonValue>[] = [];
    opening = () => {
      const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      answers.push(answer);
      return answer.promise;
    };
    const first: Promise<EntryAnswer> = pages.searchAsync(tab, "rust");
    const second: Promise<EntryAnswer> = pages.searchAsync(tab, "rust lang");
    const failure: RangeError = new RangeError("The runtime part is gone.");
    answers[0]?.resolve({ url: RESULTS, opensTab: false });
    pages.release(tab);
    answers[1]?.reject(failure);

    expect(await first).toBe(EntryAnswer.Stayed);
    await expect(second).rejects.toBe(failure);
    expect([viewOf(tab).calls.includes(`navigate ${RESULTS}`), context.opened.length]).toEqual([false, 1]);
  });

  it("opens no tab for a search Noldova Desktop refuses once a later entry took its place", async () => {
    const tab: PaneTab = await openAsync(null);
    let later: Promise<EntryAnswer> | null = null;
    vi.spyOn(tab.controller, "navigateAsync").mockImplementationOnce(() => {
      later = pages.enterAsync(tab, "example.com");
      return Promise.resolve(WebViewValues.refused("https://duckduckgo.com"));
    });

    const answer: EntryAnswer = await pages.searchAsync(tab, "rust");

    expect([answer, await later, viewOf(tab).calls, context.opened.length]).toEqual([EntryAnswer.Stayed, EntryAnswer.Gone, ["navigate https://example.com/"], 1]);
  });

  for (const script of [{ kind: "pending" }, { kind: "unheard" }] as const)
    it(`says that the page went to the search, whether its load is heard before Noldova Desktop's answer or not (${script.kind})`, async () => {
      const tab: PaneTab = await openAsync("https://one.example/");
      await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Loaded));
      context.views.script(RESULTS, script);

      expect([await pages.searchAsync(tab, "rust"), context.opened.length]).toEqual([EntryAnswer.Gone, 1]);
    });

  it("says that the page went to the search when the page before refreshes itself first, while Noldova Desktop still checks the search", async () => {
    const tab: PaneTab = await openAsync("https://one.example/");
    await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Loaded));
    vi.spyOn(tab.controller, "navigateAsync").mockImplementationOnce(() => {
      for (const isLoading of [true, false])
        viewOf(tab).emit(new ViewStateEvent("https://one.example/", "", isLoading, true, false));
      viewOf(tab).emit(new ViewStateEvent(RESULTS, "", true, true, false));
      return Promise.resolve(WebViewValues.started);
    });

    expect([await pages.searchAsync(tab, "rust"), context.opened.length]).toEqual([EntryAnswer.Gone, 1]);
  });

  it("opens no tab for a search Noldova Desktop refuses once another page loads in the tab", async () => {
    const tab: PaneTab = await openAsync("https://one.example/");
    await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Loaded));
    vi.spyOn(tab.controller, "navigateAsync").mockImplementationOnce(() => {
      viewOf(tab).emit(new ViewStateEvent("https://two.example/", "", true, true, false));
      return Promise.resolve(WebViewValues.refused("https://duckduckgo.com"));
    });

    expect([await pages.searchAsync(tab, "rust"), context.opened.length]).toEqual([EntryAnswer.Left, 1]);
  });

  it("searches for a command in a new tab of the person's own, which takes the focus", async () => {
    const instance: string = await pages.searchInNewTabAsync("rust");
    const search: PaneTab | null = await pages.showAsync(instance);

    expect([requestsOf(BrowserMethods.openSearch), requestsOf(BrowserMethods.allowTypedAddress)]).toEqual([[{ text: "rust", instance }], []]);
    expect(context.opened.map(t => [t.instance, t.title, t.activate])).toEqual([[instance, RESULTS, undefined]]);
    expect([search?.view?.profileKey, pages.takeFocus(instance, false), pages.takeFocus(instance, false)]).toEqual(["links", true, false]);
  });

  it("opens no tab for a command's search that is too long, fails, or is answered once the part closed", async () => {
    opening = () => Promise.resolve({ opensTab: false });
    await expect(pages.searchInNewTabAsync("rust")).rejects.toThrow(SearchTooLongException);
    const failure: RangeError = new RangeError("The runtime part is gone.");
    opening = () => Promise.reject(failure);
    await expect(pages.searchInNewTabAsync("rust")).rejects.toBe(failure);
    opening = () => {
      pages.close();
      return Promise.resolve({ url: RESULTS, opensTab: true });
    };
    await expect(pages.searchInNewTabAsync("rust")).rejects.toThrow(PagesInactiveException);

    expect(context.opened).toEqual([]);
  });

  it("says in the list whether the search opens a new tab: from an app's page, or while an agent has the tab or the one it came from", async () => {
    const chat: PaneTab = await openAsync(null, "workspace-1");
    const held: PaneTab = await openAsync(null);
    const opened: PaneTab = await openAsync(null);
    const own: PaneTab = await openAsync(null);
    context.emit(BrowserEvents.listedPages, { held: [held.id], opened: [opened.id], asking: [] });
    const labels = (): (string | undefined)[] => [chat, held, opened, own].map(labelOf);
    const free: (string | undefined)[] = labels();

    context.emit(BrowserEvents.pageShares, { shares: [{ instance: held.id, session: "session-1", agentName: "Scout", sites: [] }] });

    const [here, beside]: [string, string] = ["Search for “rust”", "Search for “rust” in a new tab"];
    expect([free, labels()]).toEqual([[beside, here, here, here], [beside, beside, beside, here]]);
  });

  it("completes a site the person just went to in a new tab, also before the runtime part answers that tab's field", async () => {
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    let sites: () => Promise<JsonValue> = () => Promise.resolve({ hosts: ["garden.test"] });
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTypedSites ? sites() : declared(method, parameters);
    context.emit(BrowserEvents.historyChanged, null);
    await vi.waitFor(() => expect(pages.completableSites.hosts).toEqual(["garden.test"]));

    sites = () => new Promise<JsonValue>(() => undefined);
    const suggester: EntrySuggester = suggesterOf(await openAsync(null));
    suggester.begin();
    suggester.type(new FieldEdit("gar", "insertText", "gar", false, true));
    const completion: string | null = suggester.completion;
    pages.close();

    expect([completion, context.listenersOf(BrowserEvents.historyChanged)]).toEqual(["garden.test", 0]);
  });

  it("completes a removed site no more from the first letter on, and leaves a field as typed when the list comes after its letters", async () => {
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    const answers: PromiseWithResolvers<JsonValue>[] = [];
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readTypedSites)
        return declared(method, parameters);
      const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      answers.push(answer);
      return answer.promise;
    };
    const suggester: EntrySuggester = suggesterOf(await openAsync(null));
    const type = (text: string): string | null => {
      suggester.type(new FieldEdit(text, "insertText", text.slice(-1), false, true));
      return suggester.completion;
    };
    context.emit(BrowserEvents.historyChanged, null);
    answers.at(-1)?.resolve({ hosts: ["garden.test"] });
    await vi.waitFor(() => expect(pages.completableSites.hosts).toEqual(["garden.test"]));
    const before: string | null = type("ga");

    context.emit(BrowserEvents.historyRemoved, null);
    context.emit(BrowserEvents.historyChanged, null);
    const removed: string | null = type("gar");
    answers.at(-1)?.resolve({ hosts: ["gardens.test"] });
    await vi.waitFor(() => expect(pages.completableSites.hosts).toEqual(["gardens.test"]));
    const late: string | null = suggester.completion;

    expect([before, removed, late, type("gard")]).toEqual(["garden.test", null, null, "gardens.test"]);
  });

  it("suggests the window's other tabs, and brings the chosen one forward", async () => {
    const tab: PaneTab = await openAsync(null);
    const other: PaneTab = await openAsync(null);
    await other.controller.navigateAsync("https://rust-lang.org/");
    const suggester: EntrySuggester = suggesterOf(tab);
    suggester.type(new FieldEdit("rust", "insertText", "rust", false, true));

    pages.showTab(other.id);
    pages.showTab("gone");

    expect(suggester.rows().map(t => t.value)).toEqual(["rust", other.id]);
    expect([context.opened.length, context.opened.at(-1)?.instance]).toEqual([3, other.id]);
  });

  it("adds a tab from last time to the open list once its page is read, with its icon until the icons are cleared, and brings it forward", async () => {
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const icon: string = "data:image/png;base64,iVBORw0KGgo=";
    const reading: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const answered: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage ? reading.promise : answered(method, parameters);
    const tab: PaneTab = await openAsync(null);
    context.openDocuments = [tab.id, restored];
    const reported: Promise<boolean> = pages.reportOpenAsync();
    const suggester: EntrySuggester = suggesterOf(tab);
    const offered = (): readonly unknown[] => suggester.rows().filter(t => t.value === restored).map(t => [t.kind, t.choice.image]);

    suggester.type(new FieldEdit("moss", "insertText", "moss", false, true));
    const early: readonly unknown[] = offered();
    reading.resolve({ instance: restored, profileKey: "links", url: "https://garden.example/", title: "Rust and moss", image: icon });
    await reported;
    const read: readonly unknown[] = offered();
    context.emit(BrowserEvents.iconsCleared, "workspace-1");
    const other: readonly unknown[] = offered();
    context.emit(BrowserEvents.iconsCleared, "links");
    const cleared: readonly unknown[] = offered();
    pages.showTab(restored);

    expect([early, read, other, cleared]).toEqual([[], [[EntryRowKind.Tab, icon]], [[EntryRowKind.Tab, icon]], [[EntryRowKind.Tab, null]]]);
    expect([context.opened.at(-1)?.instance, context.opened.at(-1)?.title]).toEqual([restored, "Rust and moss"]);
    context.closeByPerson(restored);
    suggester.type(new FieldEdit("moss", "insertText", "moss", false, true));
    expect(offered()).toEqual([]);
  });

  it("takes the icon of a tab with its page from the open list once its profile's icons are cleared, also for the next edit", async () => {
    const icon: string = "data:image/png;base64,iVBORw0KGgo=";
    const other: PaneTab = await openAsync("https://moss.example/");
    await vi.waitFor(() => expect(other.controller.status.url).toBe("https://moss.example/"));
    viewOf(other).emit(new ViewFaviconEvent(icon));
    const suggester: EntrySuggester = suggesterOf(await openAsync(null));
    const offered = (): readonly unknown[] => suggester.rows().filter(t => t.value === other.id).map(t => t.choice.image);

    suggester.type(new FieldEdit("moss", "insertText", "moss", false, true));
    const before: readonly unknown[] = offered();
    context.emit(BrowserEvents.iconsCleared, "workspace-1");
    const untouched: readonly unknown[] = offered();
    context.emit(BrowserEvents.iconsCleared, "links");
    const cleared: readonly unknown[] = offered();
    suggester.type(new FieldEdit("mos", "deleteContentBackward", null, false, true));

    expect([before, untouched, cleared, offered()]).toEqual([[icon], [icon], [null], [null]]);
  });

  it("takes the icon also from the row of a tab that closed while the list is open, once icons are cleared", async () => {
    const icon: string = "data:image/png;base64,iVBORw0KGgo=";
    const other: PaneTab = await openAsync("https://moss.example/");
    await vi.waitFor(() => expect(other.controller.status.url).toBe("https://moss.example/"));
    viewOf(other).emit(new ViewFaviconEvent(icon));
    const suggester: EntrySuggester = suggesterOf(await openAsync(null));
    const offered = (): readonly unknown[] => suggester.rows().filter(t => t.value === other.id).map(t => t.choice.image);

    suggester.type(new FieldEdit("moss", "insertText", "moss", false, true));
    context.closeByPerson(other.id);
    const closed: readonly unknown[] = offered();
    context.emit(BrowserEvents.iconsCleared, "links");

    expect([closed, offered()]).toEqual([[icon], [null]]);
  });

  it("suggests a tab opened behind by its address, and one whose view closed while the tab stayed by its page, each once", async () => {
    const tab: PaneTab = await openAsync(null);
    const left: PaneTab = await openAsync("https://moss.example/");
    const behind: string = pages.open("links", "https://garden.example/moss", null, tab, true);
    pages.release(left);
    const suggester: EntrySuggester = suggesterOf(tab);

    suggester.type(new FieldEdit("moss", "insertText", "moss", false, true));
    const waiting: readonly string[] = suggester.rows().filter(t => t.kind === EntryRowKind.Tab).map(t => t.value);
    pages.showTab(behind);
    const opened: PaneTab | null = await pages.showAsync(behind);
    context.views.views.at(-1)?.mount(document.createElement("div"));
    await vi.waitFor(() => expect(opened?.controller.status.url).toBe("https://garden.example/moss"));
    suggester.type(new FieldEdit("garden", "insertText", "garden", false, true));

    expect(waiting.toSorted()).toEqual([behind, left.id].toSorted());
    expect([context.opened.at(-1)?.instance, suggester.rows().filter(t => t.kind === EntryRowKind.Tab).map(t => t.value)]).toEqual([behind, [behind]]);
  });

  it("knows a page opened with an address from one the person opens to type one", async () => {
    const [typed, linked]: [PaneTab, PaneTab] = [await openAsync(null), await openAsync("https://one.example/")];
    pages.release(linked);

    expect([pages.hasAddress(typed), pages.hasAddress(await openAsync("https://one.example/")), pages.hasAddress(linked)]).toEqual([false, true, false]);
  });
});
