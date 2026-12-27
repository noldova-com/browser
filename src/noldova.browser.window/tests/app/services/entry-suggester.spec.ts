/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EntryRow } from "../../../src/app/models/entry-row.ts";
import { FieldEdit } from "../../../src/app/models/field-edit.ts";
import { SuggestedSite } from "../../../src/app/models/suggested-site.ts";
import { CompletableSites } from "../../../src/app/services/completable-sites.ts";
import { EntrySuggester } from "../../../src/app/services/entry-suggester.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("EntrySuggester", () => {
  let context: WindowContext;
  let open: readonly [string, string][];
  let isBeside: boolean;
  let hosts: readonly string[];
  let phrases: () => Promise<JsonValue>;
  let visits: () => Promise<JsonValue>;
  let suggester: EntrySuggester;

  function type(value: string, data: string | null = value, input: string = "insertText", isComposing: boolean = false): void {
    suggester.type(new FieldEdit(value, input, data, isComposing, true));
  }

  function rows(): [string, string | null][] {
    return suggester.rows().map(t => [t.choice.label, t.choice.note]);
  }

  function listingOf(pages: readonly [string, string][]): JsonValue {
    return { visits: pages.map(([url, title], index) => ({ id: index + 1, url, title, visitedAt: 5 })), icons: [], hasMore: false };
  }

  function images(): (string | null)[] {
    return suggester.rows().map(t => t.choice.image);
  }

  function asked(): JsonValue[] {
    return context.requests.filter(t => t.method === BrowserMethods.suggest).map(t => t.parameters);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    context = new WindowContext();
    context.settings.set("browser.searchSuggestions", true);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    phrases = () => Promise.resolve({ phrases: ["rust", "rust lang", "rust book"] });
    visits = () => Promise.resolve(listingOf([]));
    context.answerRequest = (method, parameters) => method === BrowserMethods.suggest ? phrases() : method === BrowserMethods.suggestVisits ? visits()
      : method === BrowserMethods.readTypedSites ? Promise.resolve({ hosts }) : declared(method, parameters);
    hosts = ["github.com"];
    open = [];
    isBeside = false;
    suggester = new EntrySuggester(context, [{ find: typed => open.map(([url, title], index) => SuggestedSite.match(typed, url, title, `tab-${index}`)).filter(t => !Object.isNull(t)) }],
      () => isBeside, new CompletableSites(context));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("puts first what Enter does, then the search, the open tabs, each page once and at most four, and the engine's phrases", async () => {
    open = [["https://docs.rs/", "Rust docs"], ["https://rust-lang.org/", ""], ["https://rust-lang.org/", "Twice"], ["https://rust-lang.org/learn", "Learn"], ["https://a.test/", "Rust"], ["https://b.test/", "Rust"]];

    type("rust");
    const before: [string, string | null][] = rows();
    await vi.advanceTimersByTimeAsync(200);

    expect(before).toEqual([["Search for “rust”", "DuckDuckGo"], ["rust-lang.org", "Open tab"], ["rust-lang.org · Learn", "Open tab"], ["docs.rs · Rust docs", "Open tab"], ["a.test · Rust", "Open tab"]]);
    expect(rows().slice(5)).toEqual([["rust lang", null], ["rust book", null]]);
    expect(suggester.rows().slice(5).map(t => t.choice.spokenNote)).toEqual(["Search with DuckDuckGo", "Search with DuckDuckGo"]);
    expect([suggester.active(), asked()]).toEqual([0, [{ text: "rust" }]]);
  });

  it("offers the search second for an address, after nothing for one it refuses, and not at all for one on this computer", () => {
    const seen: [string[], number][] = ["node.js", "nas:8080", "localhost:3000", "file:/a", " "].map(t => {
      type(t);
      return [suggester.rows().map(u => u.choice.label), suggester.active()];
    });

    expect(seen).toEqual([[["node.js", "Search for “node.js”"], 0], [["Search for “nas:8080”"], -1], [["localhost:3000"], 0], [[], -1], [[], -1]]);
  });

  it("shows on the search alone that it opens in a new tab and the engine as it names itself, and says both to a screen reader for each phrase", async () => {
    isBeside = true;
    context.settings.set("browser.searchEngine", "Brave");

    type("rust");
    await vi.advanceTimersByTimeAsync(200);

    expect(rows()).toEqual([["Search for “rust” in a new tab", "Brave Search"], ["rust lang", null], ["rust book", null]]);
    expect(suggester.rows().map(t => t.choice.spokenNote)).toEqual([null, "Search with Brave Search, in a new tab", "Search with Brave Search, in a new tab"]);
  });

  it("completes the host of a site the person chose before, for typing at the end alone, and asks only for what they typed", async () => {
    open = [["https://github.com/noldova", "Noldova"], ["https://gitlab.test/", "GitLab"]];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);

    type("Git");
    const completed: (string | null)[] = [suggester.completion, suggester.text];
    const shown: string[] = suggester.rows().map(t => t.choice.label);
    await vi.advanceTimersByTimeAsync(200);
    type("Git", null, "deleteContentBackward");
    const deleted: string | null = suggester.completion;
    type("gitl");

    expect([completed, deleted, suggester.completion]).toEqual([["Github.com", "Git"], null, null]);
    expect(shown.slice(0, 2)).toEqual(["Github.com", "Search for “Git”"]);
    expect(asked()).toEqual([{ text: "Git" }]);
  });

  it("completes a site that is neither open nor kept, the first of the list that fits, and opens it at the address the person knows", async () => {
    hosts = ["news.test", "www.google.com", "google.test"];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);

    type("goo");
    const shown: readonly unknown[] = [suggester.completion, rows(), suggester.rows()[0]?.value, suggester.active()];
    type("google.t", "t");
    const next: string | null = suggester.completion;
    type("google.", null, "deleteContentBackward");

    expect(shown).toEqual(["google.com", [["google.com", "Go to address"], ["Search for “goo”", "DuckDuckGo"]], "https://www.google.com/", 0]);
    expect([next, suggester.completion]).toEqual(["google.test", null]);
  });

  it("completes no name that the field wouldn't open as an address", async () => {
    hosts = ["intranet", "in.test"];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);

    type("in");

    expect(suggester.completion).toBe("in.test");
  });

  it("completes nothing for a letter typed before the list of sites came, so the field never changes on its own", async () => {
    suggester = new EntrySuggester(context, [], () => false, new CompletableSites(context));
    suggester.begin();
    type("git");
    await vi.advanceTimersByTimeAsync(0);

    expect(suggester.completion).toBeNull();
  });

  it("sends nothing of a completion the person takes, nor of what follows it", async () => {
    open = [["https://github.com/", "GitHub"]];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);
    type("git");

    suggester.accept();
    const taken: (string | null)[] = [suggester.text, suggester.completion];
    type("githubcom", null, "deleteContentBackward");
    await vi.advanceTimersByTimeAsync(200);

    expect([taken, asked()]).toEqual([["github.com", null], []]);
  });

  it("opens a completion the person takes at the address they know, also without the list, until they edit it or leave", async () => {
    hosts = ["www.example.test"];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);
    const opened = (): readonly (string | undefined)[] => [suggester.rows()[0]?.value, suggester.destinationOf("example.test")];

    type("exa");
    const seen: (readonly (string | undefined)[])[] = [opened()];
    suggester.accept();
    seen.push(opened());
    suggester.close();
    seen.push(opened());
    type("example.test", null, "deleteContentBackward");
    seen.push(opened());
    type("exa");
    suggester.accept();
    suggester.leave();
    seen.push(opened());

    const [known, shown]: [string, string] = ["https://www.example.test/", "example.test"];
    expect(seen).toEqual([[known, shown], [known, known], [undefined, known], [shown, shown], [undefined, shown]]);
  });

  it("keeps what the person typed when there is no completion to take", () => {
    type("rust");

    suggester.accept();

    expect([suggester.text, suggester.completion, rows()[0]]).toEqual(["rust", null, ["Search for “rust”", "DuckDuckGo"]]);
  });

  it("asks once the person pauses, and nothing while the setting is off, for pasted text, or for text that may be an address, a number or a key", async () => {
    type("r");
    type("ru", "u");
    await vi.advanceTimersByTimeAsync(199);
    type("rus", "s");
    await vi.advanceTimersByTimeAsync(200);
    for (const text of ["example.com", "4111 1111 1111", "loca", "abcdef1234567"]) {
      type(text);
      await vi.advanceTimersByTimeAsync(200);
    }
    type("rust pasted", "rust pasted", "insertFromPaste");
    await vi.advanceTimersByTimeAsync(200);
    context.settings.set("browser.searchSuggestions", false);
    type("rust");
    await vi.advanceTimersByTimeAsync(200);

    expect(asked()).toEqual([{ text: "rus" }]);
  });

  it("asks nothing once the setting goes off while the person pauses, and shows no phrase that comes after that", async () => {
    type("rust");
    context.settings.set("browser.searchSuggestions", false);
    await vi.advanceTimersByTimeAsync(200);
    const paused: number = asked().length;
    context.settings.set("browser.searchSuggestions", true);
    const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    phrases = () => answer.promise;
    type("rust");
    await vi.advanceTimersByTimeAsync(200);
    context.settings.set("browser.searchSuggestions", false);
    answer.resolve({ phrases: ["rust lang"] });
    await vi.advanceTimersByTimeAsync(0);

    expect([paused, rows().length]).toEqual([0, 1]);
  });

  it("knows every row the person can press since their last edit, also one that an answer replaced, and none from before it", async () => {
    type("rust");
    await vi.advanceTimersByTimeAsync(200);
    phrases = () => Promise.resolve({ phrases: ["rusty"] });
    type("rus");
    const [search, lang]: readonly EntryRow[] = suggester.rows();
    await vi.advanceTimersByTimeAsync(200);

    const known: (string | undefined)[] = [search, lang].map(t => Object.isUndefined(t) ? undefined : suggester.rowOf(t.choice)?.value);
    const shown: string[] = suggester.rows().map(t => t.value);
    type("ru");
    const afterTyping: (EntryRow | null)[] = [search, lang].map(t => Object.isUndefined(t) ? null : suggester.rowOf(t.choice));
    const [last]: readonly EntryRow[] = suggester.rows();
    suggester.close();

    expect([known, shown, afterTyping]).toEqual([["rus", "rust lang"], ["rus", "rusty"], [null, null]]);
    expect(Object.isUndefined(last) ? undefined : suggester.rowOf(last.choice)).toBeNull();
  });

  it("keeps the phrases that still fit until the engine answers, and drops an answer for older text", async () => {
    type("rust");
    await vi.advanceTimersByTimeAsync(200);
    const late: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    phrases = () => late.promise;
    type("rust l", "l");
    const kept: string[] = suggester.rows().map(t => t.choice.label);
    await vi.advanceTimersByTimeAsync(200);
    type("rust lang", "ang");
    late.resolve({ phrases: ["rust late"] });
    await vi.advanceTimersByTimeAsync(0);

    expect([kept, suggester.rows().map(t => t.choice.label)]).toEqual([["Search for “rust l”", "rust lang"], ["Search for “rust lang”"]]);
  });

  it("leaves the phrases as they are once the person moves in the list, whether the engine is still to be asked or to answer, until they type again", async () => {
    type("rust");
    await vi.advanceTimersByTimeAsync(200);
    const late: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    phrases = () => late.promise;
    type("rust l", "l");
    await vi.advanceTimersByTimeAsync(200);
    suggester.move(1);
    late.resolve({ phrases: ["rust late", "rust lights"] });
    await vi.advanceTimersByTimeAsync(0);
    const answered: [string | undefined, number] = [suggester.rows()[suggester.active()]?.choice.label, asked().length];
    phrases = () => Promise.resolve({ phrases: ["rust language"] });
    type("rust la", "a");
    suggester.move(1);
    await vi.advanceTimersByTimeAsync(200);
    const unasked: [string | undefined, number] = [suggester.rows()[suggester.active()]?.choice.label, asked().length];
    type("rust lan", "n");
    await vi.advanceTimersByTimeAsync(200);

    expect([answered, unasked, suggester.rows().map(t => t.choice.label)]).toEqual([["rust lang", 2], ["rust lang", 2], ["Search for “rust lan”", "rust language"]]);
  });

  it("waits for the end of an input method's composition", async () => {
    type("\u30eb\u30b9", "\u30eb\u30b9", "insertCompositionText", true);
    await vi.advanceTimersByTimeAsync(200);
    const composing: [number, number] = [suggester.rows().length, asked().length];
    suggester.endComposition(true);
    await vi.advanceTimersByTimeAsync(200);

    expect([composing, suggester.rows().length > 0, asked()]).toEqual([[0, 0], true, [{ text: "\u30eb\u30b9" }]]);
  });

  it("moves through the rows and around, and not through none", () => {
    suggester.move(1);
    const none: number = suggester.active();
    type("node.js");
    const seen: number[] = [1, 1, -1].map(t => {
      suggester.move(t);
      return suggester.active();
    });
    type("nas:8080");
    suggester.move(-1);

    expect([none, seen, suggester.active()]).toEqual([-1, [1, 0, 1], 0]);
  });

  it("puts pages of the history after open tabs that fit as well, each address once, and opens one as its address", async () => {
    open = [["https://rust-lang.org/", "Rust"], ["https://b.test/", "Rust"]];
    visits = () => Promise.resolve(listingOf([["https://rust-lang.org/", "rust, the rust page"], ["https://rust-lang.org/learn", "Learn"], ["https://c.test/", "Rust"], ["https://d.test/", "Other"]]));

    type("rust");
    const before: number = suggester.rows().length;
    await vi.advanceTimersByTimeAsync(50);

    expect([before, rows().slice(1)]).toEqual([3, [["rust-lang.org · Rust", "Open tab"], ["rust-lang.org · Learn", "History"], ["b.test · Rust", "Open tab"], ["c.test · Rust", "History"]]]);
    expect([suggester.rows()[2]?.kind, suggester.rows()[2]?.value, suggester.active()]).toEqual(["Address", "https://rust-lang.org/learn", 0]);
    expect(context.requests.filter(t => t.method === BrowserMethods.suggestVisits).map(t => t.parameters)).toEqual([{ text: "rust", before: null }]);
  });

  it("puts bookmarks after open tabs and before the history for the same fit, and an address that is several of them once, as the first", async () => {
    suggester = new EntrySuggester(context, [{ find: typed => [SuggestedSite.match(typed, "https://a.test/", "My rust", "tab-1")].filter(t => !Object.isNull(t)) },
      { find: typed => [["https://a.test/", "Rust"], ["https://b.test/", "Rust"], ["https://rust-lang.org/", ""]].map(([url = "", title = ""]) => SuggestedSite.match(typed, url, title, null, true)).filter(t => !Object.isNull(t)) }], () => false, new CompletableSites(context));
    visits = () => Promise.resolve(listingOf([["https://b.test/", "Rust"], ["https://c.test/", "Rust"]]));

    type("rust");
    await vi.advanceTimersByTimeAsync(50);

    expect(rows().slice(1)).toEqual([["rust-lang.org", "Bookmark"], ["a.test · My rust", "Open tab"], ["b.test · Rust", "Bookmark"], ["c.test · Rust", "History"]]);
    expect([suggester.rows()[1]?.kind, suggester.rows()[1]?.value, suggester.rows()[1]?.choice.icon]).toEqual(["Address", "https://rust-lang.org/", "star"]);
  });

  it("shows a page of the history once for a host and a title, and not beside the first row that opens it, so other pages have room", async () => {
    hosts = ["www.search.test"];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);
    visits = () => Promise.resolve(listingOf([["https://www.search.test/", "Search"], ["https://www.search.test/?q=1", "Results"], ["https://www.search.test/?q=2", "Results"],
      ["https://www.search.test/a?q=1", ""], ["https://www.search.test/a?q=2", ""], ["https://search.test/b", "Results"]]));

    type("sear");
    await vi.advanceTimersByTimeAsync(50);
    const typed: readonly unknown[] = [rows().map(([label]) => label), suggester.rows()[2]?.value];
    type("search.test/b");
    await vi.advanceTimersByTimeAsync(50);

    expect(typed).toEqual([["search.test", "Search for \u201csear\u201d", "www.search.test \u00b7 Results", "www.search.test/a", "search.test \u00b7 Results"], "https://www.search.test/?q=1"]);
    expect(rows().filter(([, note]) => note === "History")).toEqual([]);
  });

  it("hides a page of the history behind an open tab or a bookmark with its address, also at a place in the page, and keeps one with only their site and title", async () => {
    suggester = new EntrySuggester(context, [{ find: typed => [SuggestedSite.match(typed, "https://garden.test/#top", "Garden", "tab-1"),
      SuggestedSite.match(typed, "https://garden.test/beds", "Garden", null, true)].filter(t => !Object.isNull(t)) }], () => false, new CompletableSites(context));
    visits = () => Promise.resolve(listingOf([["https://garden.test/seeds", "Garden"], ["https://garden.test/tools", "Garden"], ["https://garden.test/beds", "Garden"], ["https://garden.test/", "Start"]]));

    type("gard");
    await vi.advanceTimersByTimeAsync(50);

    expect(suggester.rows().slice(1).map(t => t.value)).toEqual(["tab-1", "https://garden.test/beds", "https://garden.test/seeds"]);
  });

  it("shows a site's icon in front of its rows and of the address that opens it, and the row's symbol for a site without one", async () => {
    const [tab, kept]: [string, string] = ["data:image/png;base64,AA==", "data:image/png;base64,AQ=="];
    suggester = new EntrySuggester(context, [{ find: typed => [SuggestedSite.match(typed, "https://github.com/noldova", "Noldova", "tab-1", false, tab),
      SuggestedSite.match(typed, "https://gitlab.test/", "GitLab", null, true)].filter(t => !Object.isNull(t)) }], () => false, new CompletableSites(context));
    visits = () => Promise.resolve({ visits: [["https://github.com/other", "Other"], ["https://git.test/", "Git"], ["https://gitea.test/", "Gitea"], ["nowhere", "Git"]].map(([url = "", title = ""], index) => ({ id: index + 1, url, title, visitedAt: 5 })),
      icons: [{ host: "git.test", image: kept }, { host: "gitea.test", image: "https://gitea.test/icon.png" }], hasMore: false });
    hosts = ["www.github.com"];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);

    type("git");
    const before: (string | null)[] = images();
    await vi.advanceTimersByTimeAsync(50);
    const answered: (string | null)[] = images();
    const symbols: (string | null)[] = suggester.rows().map(t => t.choice.icon);
    type("git.", ".");
    const last: readonly unknown[] = [rows().at(-1), images().at(-1)];
    type("gite");
    await vi.advanceTimersByTimeAsync(50);

    expect([before, answered]).toEqual([[tab, null, tab, null], [tab, null, tab, null, tab, kept]]);
    expect(symbols).toEqual(["public", "search", "public", "star", "history", "history"]);
    expect([last, rows().at(-1), images().at(-1)]).toEqual([[["git.test \u00b7 Git", "History"], kept], ["gitea.test \u00b7 Gitea", "History"], null]);
  });

  it("takes in a tab known only after the edit, until the person chooses among the rows or the list closes", () => {
    type("rust");
    open = [["https://a.test/", "Rust"]];
    suggester.findAgain();
    const late: readonly unknown[] = [suggester.rows().map(t => t.value), suggester.active()];
    suggester.move(1);
    open = [["https://b.test/", "Rust"], ["https://a.test/", "Rust"]];
    suggester.findAgain();
    const chosen: readonly unknown[] = [suggester.rows().map(t => t.value), suggester.active()];
    type("rus");
    suggester.close();
    suggester.findAgain();

    expect([late, chosen, suggester.rows()]).toEqual([[["rust", "tab-0"], 0], [["rust", "tab-0"], 1], []]);
  });

  it("takes cleared icons from the rows and leaves the chosen one, and the history's go with its own icons, also from an answer still to come", async () => {
    const [tab, kept]: [string, string] = ["data:image/png;base64,AA==", "data:image/png;base64,AQ=="];
    hosts = [];
    suggester = new EntrySuggester(context, [{ find: typed => [SuggestedSite.match(typed, "https://github.com/", "GitHub", "tab-1", false, tab)].filter(t => !Object.isNull(t)) }], () => false,
      new CompletableSites(context));
    const listing: JsonValue = { visits: [{ id: 1, url: "https://git.test/", title: "Git", visitedAt: 5 }], icons: [{ host: "git.test", image: kept }], hasMore: false };
    visits = () => Promise.resolve(listing);
    type("git");
    await vi.advanceTimersByTimeAsync(50);
    suggester.move(1);
    const before: readonly unknown[] = [images(), suggester.active()];
    suggester.clearImages(() => false, false);
    const untouched: readonly unknown[] = [images(), suggester.active()];
    suggester.clearImages(t => t === "tab-1", false);
    const other: readonly unknown[] = [images(), suggester.active()];
    suggester.clearImages(() => true, true);
    const cleared: readonly unknown[] = [images(), suggester.active()];
    const late: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    visits = () => late.promise;
    type("gi");
    await vi.advanceTimersByTimeAsync(50);
    suggester.clearImages(() => true, true);
    late.resolve(listing);
    await vi.advanceTimersByTimeAsync(0);

    expect([before, untouched, other, cleared]).toEqual([[[null, tab, kept], 1], [[null, tab, kept], 1], [[null, null, kept], 1], [[null, null, null], 1]]);
    expect(images()).toEqual([null, null, null]);
  });

  it("leaves a chosen bookmark its own icon in a clear, also once a tab with its address is known", () => {
    const [own, other]: [string, string] = ["data:image/png;base64,AA==", "data:image/png;base64,AQ=="];
    const isTabKnown: { value: boolean } = { value: false };
    hosts = [];
    suggester = new EntrySuggester(context, [{ find: typed => (isTabKnown.value ? [SuggestedSite.match(typed, "https://git.test/", "Git", "tab-1", false, other)] : []).filter(t => !Object.isNull(t)) },
      { find: typed => [SuggestedSite.match(typed, "https://git.test/", "Git", null, true, own)].filter(t => !Object.isNull(t)) }], () => false, new CompletableSites(context));
    type("git");
    suggester.move(1);
    isTabKnown.value = true;
    suggester.findAgain();

    suggester.clearImages(() => true, true);

    expect([rows()[suggester.active()], images()]).toEqual([["git.test \u00b7 Git", "Bookmark"], [null, own]]);
  });

  it("marks the letters that fit in the address it completes, in a page's address and in its title", async () => {
    open = [["https://github.com/", "A git host"]];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);

    type("git");

    expect(suggester.rows().map(t => t.choice.matches.map(({ start, length }) => [start, length]))).toEqual([[[0, 3]], [], [[0, 3], [15, 3]]]);
  });

  it("completes a bookmark's site only once the person chose it before", async () => {
    suggester = new EntrySuggester(context, [{ find: typed => ["https://github.com/", "https://gitlab.test/"].map(t => SuggestedSite.match(typed, t, "", null, true)).filter(t => !Object.isNull(t)) }], () => false, new CompletableSites(context));
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);

    expect(["git", "gitl"].map(t => {
      type(t);
      return suggester.completion;
    })).toEqual(["github.com", null]);
  });

  it("keeps the pages of the history that still fit until the next answer, completes none of them, and takes no answer once the person chose or left", async () => {
    hosts = [];
    suggester.begin();
    await vi.advanceTimersByTimeAsync(0);
    visits = () => Promise.resolve(listingOf([["https://github.com/", "GitHub"], ["https://gitlab.test/", "GitLab"]]));
    type("git");
    await vi.advanceTimersByTimeAsync(50);
    const { promise, resolve } = Promise.withResolvers<JsonValue>();
    visits = () => promise;
    type("gith");
    const kept: readonly unknown[] = [rows().slice(1), suggester.completion];
    await vi.advanceTimersByTimeAsync(50);

    suggester.move(1);
    resolve(listingOf([["https://other.test/", "Githat"]]));
    await vi.advanceTimersByTimeAsync(50);
    const chosen: string[] = suggester.rows().map(t => t.choice.label);
    type("");

    expect([kept, chosen[1], suggester.rows()]).toEqual([[[["github.com · GitHub", "History"]], null], "github.com · GitHub", []]);
  });

  it("logs only the kind of a failure to find pages of the history", async () => {
    visits = () => Promise.reject(new RangeError("secret words"));

    type("secret words");
    await vi.advanceTimersByTimeAsync(50);

    expect(context.logs).toEqual(["The history's pages for the address field weren't read: RangeError."]);
  });

  it("logs only the kind of a failure, never the text", async () => {
    phrases = () => Promise.reject(new RangeError("secret words"));
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTypedSites ? Promise.reject(new RangeError("secret words")) : declared(method, parameters);

    suggester.begin();
    type("secret words");
    await vi.advanceTimersByTimeAsync(200);

    expect(context.logs).toEqual(["The sites the person typed weren't read, so the address field completes none: RangeError.", "The search engine's suggestions weren't read: RangeError."]);
  });

  it("closes, and once the field holds something else, sends nothing until the person types over it", async () => {
    type("rust");
    suggester.leave();
    await vi.advanceTimersByTimeAsync(200);
    const left: [number, number] = [suggester.rows().length, suggester.active()];
    type("words of the page x", "x");
    await vi.advanceTimersByTimeAsync(200);

    expect([left, asked()]).toEqual([[0, -1], []]);
  });
});
