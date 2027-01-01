/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

/**
 * The name of an agent tool that the browser module registers with the base's tool registry.
 */
export declare type BrowserToolName =
  | "browser_navigate"
  | "browser_snapshot"
  | "browser_click"
  | "browser_type"
  | "browser_press_key"
  | "browser_screenshot"
  | "browser_console"
  | "browser_wait_for"
  | "browser_tabs";

/**
 * The browser module's agent tool names.
 */
export declare class BrowserToolNames {
  /**
   * `browser_navigate`: Opens an address in the page.
   */
  public static readonly navigate: BrowserToolName;

  /**
   * `browser_snapshot`: Reads the page's accessibility tree, with a reference for each element.
   */
  public static readonly snapshot: BrowserToolName;

  /**
   * `browser_click`: Clicks an element by its reference.
   */
  public static readonly click: BrowserToolName;

  /**
   * `browser_type`: Types text into an element by its reference.
   */
  public static readonly type: BrowserToolName;

  /**
   * `browser_press_key`: Presses a key in the page.
   */
  public static readonly pressKey: BrowserToolName;

  /**
   * `browser_screenshot`: Captures the page, or an area of it.
   */
  public static readonly screenshot: BrowserToolName;

  /**
   * `browser_console`: Reads the page's console messages.
   */
  public static readonly console: BrowserToolName;

  /**
   * `browser_wait_for`: Waits until text appears in the page or leaves it.
   */
  public static readonly waitFor: BrowserToolName;

  /**
   * `browser_tabs`: Lists the pages the session can use: its own page and the tabs the person shared with it.
   */
  public static readonly tabs: BrowserToolName;

  /**
   * Every tool name, each once, in the order the module registers the tools.
   *
   * @example
   * ```ts
   * import { BrowserToolNames } from "@noldova/browser.protocol";
   *
   * const registered: number = BrowserToolNames.all.length;
   * ```
   */
  public static readonly all: readonly BrowserToolName[];

  /**
   * Tells whether a name, such as one a tool call carries, is one of the module's tool names.
   *
   * @param value The name to look up; it matches only exactly, case included.
   * @returns `true` when `value` is one of {@link BrowserToolNames.all}, which narrows it to {@link BrowserToolName}; `false` otherwise.
   * @example
   * ```ts
   * import { BrowserToolNames } from "@noldova/browser.protocol";
   *
   * BrowserToolNames.includes("browser_click");
   * BrowserToolNames.includes("Browser_Click");
   * ```
   */
  public static includes(value: string): value is BrowserToolName;
}

/**
 * The names of the events the browser module's runtime part sends its window part.
 */
export declare class BrowserEvents {
  /**
   * Tells every window which workspace cleared its saved tab images. The payload is the profile key.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const event: string = BrowserEvents.iconsCleared;
   * ```
   */
  public static readonly iconsCleared: string;

  /**
   * The event that tells every window what an agent does on a page document, from the moment its call reaches the page until the call ends.
   * It carries a {@link PageActivity} in its wire form; the last one of an activity has the state `Ended`.
   *
   * @example
   * ```ts
   * import { BrowserEvents, PageAction, PageActivity, PageActivityState, PageBox, PagePoint } from "@noldova/browser.protocol";
   *
   * const activity: PageActivity = new PageActivity("0f8fad5b-d9cb-469f-a165-70867728950e", "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", "Scout",
   *   PageAction.Clicking, PageActivityState.Acting, new PageBox(120, 340, 96, 32), new PagePoint(168, 356), null, false);
   * const event: string = BrowserEvents.pageActivity;
   * ```
   */
  public static readonly pageActivity: string;

  /**
   * The event that tells every window which of the person's tabs are shared with an agent session, sent after each change: a share, its end,
   * and a site the person allows or no longer allows in one. It carries a {@link PageShares} in its wire form, with every share left.
   *
   * @example
   * ```ts
   * import { BrowserEvents, PageShare, PageShares } from "@noldova/browser.protocol";
   *
   * const shares: PageShares = new PageShares([new PageShare("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout", [])]);
   * const event: string = BrowserEvents.pageShares;
   * ```
   */
  public static readonly pageShares: string;

  /**
   * The event that tells every window which of the person's tabs open only the workspace's sites because of an agent, sent after each change.
   * It carries a {@link ListedPages} in its wire form, with every such tab, and with those where the person is asked again what a page may use.
   *
   * @example
   * ```ts
   * import { BrowserEvents, ListedPages } from "@noldova/browser.protocol";
   *
   * const listed: ListedPages = new ListedPages(["0f8fad5b-d9cb-469f-a165-70867728950e"], [], ["0f8fad5b-d9cb-469f-a165-70867728950e"]);
   * const event: string = BrowserEvents.listedPages;
   * ```
   */
  public static readonly listedPages: string;

  /**
   * Invalidate target snapshots without broadcasting any tab metadata.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.targetSharesChanged;
   * ```
   */
  public static readonly targetSharesChanged: string;

  /**
   * The event that tells every window what the ad blocker did on a page document, sent as it blocks more and when blocking turns on or off there.
   * It carries a {@link PageBlocking} in its wire form, with the 50 most blocked hosts at most, the most blocked first.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.pageBlocking;
   * ```
   */
  public static readonly pageBlocking: string;

  /**
   * The event that tells every window that the filter lists started or finished an update. It carries a {@link FilterLists} in its wire form.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.filterListsChanged;
   * ```
   */
  public static readonly filterListsChanged: string;

  /**
   * The event that tells every window that the history changed. It carries null, so no address leaves the runtime part with it.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.historyChanged;
   * ```
   */
  public static readonly historyChanged: string;

  /**
   * The event that tells every window that entries were removed from the history, before the one that says it changed. A window then drops at once
   * what it read of the history. It carries null, so no address leaves the runtime part with it.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.historyRemoved;
   * ```
   */
  public static readonly historyRemoved: string;

  /**
   * The event that tells every window that the remembered zooms of sites changed. It carries null, so no site's name leaves the runtime part with it.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.siteZoomsChanged;
   * ```
   */
  public static readonly siteZoomsChanged: string;

  /**
   * The event that tells every window that the bookmarks changed. It carries null, so no address leaves the runtime part with it.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.bookmarksChanged;
   * ```
   */
  public static readonly bookmarksChanged: string;

  /**
   * The event that tells every window that the person's closed tabs changed. It carries null, so no address leaves the runtime part with it.
   *
   * @example
   * ```ts
   * import { BrowserEvents } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserEvents.closedPagesChanged;
   * ```
   */
  public static readonly closedPagesChanged: string;

  /**
   * Tells that the kept groups of tabs changed.
   */
  public static readonly tabGroupsChanged: string;

  /**
   * Tells that the person cleared any of the history, and with {@link KeptGroupPages} which pages the kept groups of tabs still have.
   */
  public static readonly tabGroupsCleared: string;
}

/**
 * The names of the requests the browser module's window part sends its runtime part.
 */
export declare class BrowserMethods {
  /**
   * The request that allows the origin of an address the person typed in a pane, for the workspace the pane's profile key names.
   * It carries an {@link TypedAddressRequest} and is answered with a {@link TypedAddressAnswer}.
   *
   * @example
   * ```ts
   * import { BrowserMethods, TypedAddressRequest } from "@noldova/browser.protocol";
   *
   * const request: TypedAddressRequest = new TypedAddressRequest("folder-1", "https://example.com/");
   * const method: string = BrowserMethods.allowTypedAddress;
   * ```
   */
  public static readonly allowTypedAddress: string;

  /**
   * The request that lets a page's view follow a redirect of the address the person typed there, to an origin its workspace doesn't allow.
   * The runtime part judges the redirect's address as a typed one and allows its origin for that view only, without keeping it, so it never
   * joins the workspace; the view keeps it until {@link BrowserMethods.endTypedRedirects}, an agent acts on the page, or the view closes.
   * Once an agent's call ended the view's redirects, the request fails for that view until {@link BrowserMethods.endTypedRedirects}.
   * It carries an {@link TypedRedirectRequest} and is answered with a {@link TypedAddressAnswer}.
   *
   * @example
   * ```ts
   * import { BrowserMethods, TypedRedirectRequest } from "@noldova/browser.protocol";
   *
   * const request: TypedRedirectRequest = new TypedRedirectRequest("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", "https://www.example.com/");
   * const method: string = BrowserMethods.passTypedRedirect;
   * ```
   */
  public static readonly passTypedRedirect: string;

  /**
   * Checks an external address and records that the new tab must ask again for site permissions.
   * Carries a {@link TypedAddressRequest} with the new tab's instance. Returns a {@link TypedAddressAnswer} with the decision and the reason for a refusal.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.prepareBrowserLink;
   * ```
   */
  public static readonly prepareBrowserLink: string;

  /**
   * The request that names the page a new page opens from, before the new page opens.
   * While an agent acts on a tab of the person's, or on one it opened from, the new page may open only the workspace's allowed sites too.
   * It carries a {@link PageOpeningRequest} and is answered with a boolean, whether the new page may open only those sites.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageOpeningRequest } from "@noldova/browser.protocol";
   *
   * const request: PageOpeningRequest = new PageOpeningRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.openFromPage;
   * ```
   */
  public static readonly openFromPage: string;

  /**
   * The request that ends the redirects a page's view follows, once the typed load ends: the view has only its workspace's origins again,
   * and the next typed load's redirects may pass.
   * It carries an {@link PageRequest} and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.endTypedRedirects;
   * ```
   */
  public static readonly endTypedRedirects: string;

  /**
   * The request that gives a page's new view its workspace's origins, as the view's `Opened` event does, and answers once the view has them
   * and its frame tree is read or refused, so the window part sends the view to its first address only then: a page another page opened, or
   * one the window restores. A refused frame tree leaves the view's first load unfollowed until a commit or a read names its main frame.
   * It carries an {@link PageRequest} and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.readyPage;
   * ```
   */
  public static readonly readyPage: string;

  /**
   * The request that keeps a page document's workspace and last address, so a page the window restores opens in its workspace again.
   * It carries an {@link PageRecord} and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRecord } from "@noldova/browser.protocol";
   *
   * const record: PageRecord = new PageRecord("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", "https://example.com/");
   * const method: string = BrowserMethods.rememberPage;
   * ```
   */
  public static readonly rememberPage: string;

  /**
   * The request that gives a page document's record. It carries an {@link PageRequest} and is answered with the
   * {@link PageRecord}, or null when the module keeps none for the instance.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.readPage;
   * ```
   */
  public static readonly readPage: string;

  /**
   * The request that forgets a page document that closed. It carries a {@link PageClosingRequest} and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.forgetPage;
   * ```
   */
  public static readonly forgetPage: string;

  /**
   * The request that clears one part of a profile's browsing data, as {@link BrowsingDataPart} says.
   * It carries a {@link BrowsingDataRequest} and is answered with null once that part is cleared.
   * For {@link BrowsingDataPart}'s `SiteData`, when only something that goes after what the sites saved wasn't cleared, such as a workspace's zoom levels, the
   * answer is a {@link BrowsingDataLeft}: the saved files, which go with it, are gone. It fails when anything else wasn't cleared, and for every other part
   * whenever something of it wasn't.
   *
   * @example
   * ```ts
   * import { BrowserMethods, BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
   *
   * const request: BrowsingDataRequest = new BrowsingDataRequest("folder-1", BrowsingDataPart.SiteData);
   * const method: string = BrowserMethods.clearBrowsingData;
   * ```
   */
  public static readonly clearBrowsingData: string;

  /**
   * The request that has the runtime part say in a notification that a part wasn't cleared, for a window whose own place to say so has closed.
   * It carries the {@link BrowsingDataRequest} that failed and is answered with null. Nothing is posted when a later try has cleared the part.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.sayNotCleared;
   * ```
   */
  public static readonly sayNotCleared: string;

  /**
   * The request for the name of the app the module runs in, as the app's build names it.
   * It carries nothing and is answered with the name, a string; it fails when the build's product file can't be read.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.readAppName;
   * ```
   */
  public static readonly readAppName: string;

  /**
   * The request that ends the agent calls running on a page, from the person's Stop teammate or Take over in the page's bar: each fails as stopped.
   * Take over also refuses the later calls on the page of the session that last acted on it and of every session opened for the same scope, until that session ends.
   * It carries an {@link PageStopRequest} and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageStopRequest } from "@noldova/browser.protocol";
   *
   * const request: PageStopRequest = new PageStopRequest("0f8fad5b-d9cb-469f-a165-70867728950e", true);
   * const method: string = BrowserMethods.stopPage;
   * ```
   */
  public static readonly stopPage: string;

  /**
   * The request that gives the activities of the agent calls running on the pages, as {@link PageActivity} values, each as its last
   * `browser.pageActivity` event said; a window reads them again after the runtime started again, since the events sent meanwhile are lost.
   * It carries null and is answered with the array.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.readActivities;
   * ```
   */
  public static readonly readActivities: string;

  /**
   * The request that makes a page document the asking window's, unless another window has it, checking and holding in one step, so of
   * two windows that claim a page at once only one has it. A window has a page until it forgets it, it closes for good or its connection
   * goes. It carries an {@link PageRequest} and is answered with an {@link PageClaim}.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.claimPage;
   * ```
   */
  public static readonly claimPage: string;

  /**
   * The request that makes the page documents a window has open, shown or not, the window's, apart from those another window has.
   * It carries an {@link OpenPagesRequest}, empty when the window has none, and is answered with an {@link HeldPages}, which names the ones another window has.
   *
   * @example
   * ```ts
   * import { BrowserMethods, OpenPagesRequest } from "@noldova/browser.protocol";
   *
   * const request: OpenPagesRequest = new OpenPagesRequest(["0f8fad5b-d9cb-469f-a165-70867728950e"]);
   * const method: string = BrowserMethods.holdPages;
   * ```
   */
  public static readonly holdPages: string;

  /**
   * The request a window sends at a start that opens without the person's own tabs from last time. It carries an {@link OpenPagesRequest} with
   * the page documents the window has open, shown or not, and is answered with a {@link PutAwayPages}, which names the ones the window closes:
   * those from before the runtime part started that no window has taken up since. Each with an address is now among the closed tabs.
   *
   * @example
   * ```ts
   * import { BrowserMethods, OpenPagesRequest } from "@noldova/browser.protocol";
   *
   * const request: OpenPagesRequest = new OpenPagesRequest(["0f8fad5b-d9cb-469f-a165-70867728950e"]);
   * const method: string = BrowserMethods.putAwayPages;
   * ```
   */
  public static readonly putAwayPages: string;

  /**
   * The request that lets go of a page document the asking window has, keeping its record, as when Noldova Desktop refuses to open a page the
   * window claimed; a page another window has stays that window's. It carries an {@link PageRequest} and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.letGoPage;
   * ```
   */
  public static readonly letGoPage: string;

  /**
   * The request a window makes for a page document whose tab is about to move to another window. From then on another window may claim the
   * page, and it stays the asking window's until one does, since the tab may stay after all. It carries a {@link PageRecord} and is answered
   * with null; the module keeps that record only for a page it has none of, such as a tab whose page hasn't opened yet, so the tab opens in the other window. A page
   * another window has stays as it is.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRecord } from "@noldova/browser.protocol";
   *
   * const request: PageRecord = new PageRecord("0f8fad5b-d9cb-469f-a165-70867728950e", "links", "");
   * const method: string = BrowserMethods.leavePage;
   * ```
   */
  public static readonly leavePage: string;

  /**
   * The request that shares one of the person's own tabs, a page document of the `links` workspace open in a window, with an agent session,
   * ending any earlier share of the tab and giving the tab back to a session the person took it from. It carries a {@link PageShareRequest}
   * and is answered with null.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageShareRequest } from "@noldova/browser.protocol";
   *
   * const request: PageShareRequest = new PageShareRequest("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout");
   * const method: string = BrowserMethods.sharePage;
   * ```
   */
  public static readonly sharePage: string;

  /**
   * The request that ends a tab's share: the session's call running in it stops, and its later calls there fail. It carries a
   * {@link PageRequest} and is answered with null, also for a tab that isn't shared.
   *
   * @example
   * ```ts
   * import { BrowserMethods, PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * const method: string = BrowserMethods.stopSharing;
   * ```
   */
  public static readonly stopSharing: string;

  /**
   * The request that reads every shared tab, as a window does when it starts or reconnects. It carries null and is answered with a
   * {@link PageShares} in its wire form.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.readShares;
   * ```
   */
  public static readonly readShares: string;

  /**
   * The request that reads which of the person's tabs open only the workspace's sites because of an agent, as a window does when it starts or
   * reconnects. It carries null and is answered with a {@link ListedPages} in its wire form.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.readListedPages;
   * ```
   */
  public static readonly readListedPages: string;

  /**
   * The request that says the person goes back, forward or loads a page again themself, before the page goes there. A tab that still opens
   * only the workspace's sites because of an agent, though it is no longer shared, opens any public site from then on; it changes nothing in
   * any other tab. It carries a {@link PageRequest} and is answered with null once the tab is open.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const method: string = BrowserMethods.resumePage;
   * ```
   */
  public static readonly resumePage: string;

  /**
   * Stop the observed tab generation with its target share id or direct session id.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.stopTargetShare;
   * ```
   */
  public static readonly stopTargetShare: string;

  /**
   * Reads what the ad blocker did on a page document. Its parameters are a {@link PageRequest}, and its answer a {@link PageBlocking}, both in their wire form.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readBlocking;
   * ```
   */
  public static readonly readBlocking: string;

  /**
   * Reads the state of the filter lists. It takes no parameters, and its answer is a {@link FilterLists} in its wire form.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readFilterLists;
   * ```
   */
  public static readonly readFilterLists: string;

  /**
   * Updates the filter lists now, or waits for the update that runs. It takes no parameters, and its answer is a {@link FilterLists} in its wire form,
   * whose `hasFailed` says whether the lists stayed as they were.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.updateFilterLists;
   * ```
   */
  public static readonly updateFilterLists: string;

  /**
   * Asks the search engine for its suggestions for the text the person types, while the setting Suggestions from the search engine is on and
   * {@link SuggestibleText} lets it go. It carries a {@link SuggestionRequest} and is answered with {@link SuggestedPhrases}, none when the engine fails.
   * A newer request ends the one before it.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.suggest;
   * ```
   */
  public static readonly suggest: string;

  /**
   * Gives the address of a search and where it opens: in the page it was entered in when that is a tab of the person's own no agent acts in, or in a new one.
   * Whoever the tab is shared with asks again before reading the search engine's pages there.
   * It carries a {@link SearchRequest} and is answered with a {@link SearchOpening}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.openSearch;
   * ```
   */
  public static readonly openSearch: string;

  /**
   * Reads the sites the address field may complete. It takes no parameters and is answered with {@link TypedSites}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readTypedSites;
   * ```
   */
  public static readonly readTypedSites: string;

  /**
   * Reads entries of the history of the person's own tabs. It carries a {@link HistoryRequest} and is answered with a {@link HistoryListing}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readHistory;
   * ```
   */
  public static readonly readHistory: string;

  /**
   * Finds the pages of the history that fit what the person types in the address field best, at most eight, each address once and pages of one site with the same title once. It carries a {@link HistoryRequest} and is answered with a {@link HistoryListing}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.suggestVisits;
   * ```
   */
  public static readonly suggestVisits: string;

  /**
   * Removes an entry from the history. It carries a {@link VisitRequest} and is answered with null once the entry is gone from the file.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.removeVisit;
   * ```
   */
  public static readonly removeVisit: string;

  /**
   * Removes every entry of a site from the history, which the address field then completes no more until the person types or presses its address again. It carries a {@link SiteRequest} and is answered with null once the entries are gone from the file.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.removeSiteVisits;
   * ```
   */
  public static readonly removeSiteVisits: string;

  /**
   * Removes the whole history, and lets the address field complete none of the sites the person went to before. It takes no parameters and is answered with null once the entries are gone from the file.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.clearHistory;
   * ```
   */
  public static readonly clearHistory: string;

  /**
   * Takes what the person removed from the history out of what the app keeps
   * of their open tabs, where an earlier try was cut off or failed. It
   * carries null and is answered with whether nothing of it is left there, so
   * that a tab may come back with its earlier pages.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.settleRemovals;
   * ```
   */
  public static readonly settleRemovals: string;

  /**
   * Reads the zooms the person gave sites in one workspace. It carries a {@link SiteZoomsRequest} and is answered with {@link SiteZooms}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readSiteZooms;
   * ```
   */
  public static readonly readSiteZooms: string;

  /**
   * Remembers the zoom the person gave the site a tab shows, or forgets it. It carries a {@link ZoomRequest} and is answered with null, also when it isn't remembered, as in a tab an agent has used.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.rememberZoom;
   * ```
   */
  public static readonly rememberZoom: string;

  /**
   * Puts a site on one of the lists of sites in the settings, or takes it off, for the person. It carries a {@link SiteListingRequest} and is answered with null once the list is saved.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.listSite;
   * ```
   */
  public static readonly listSite: string;

  /**
   * Reads the bookmarks. It carries null and is answered with a {@link BookmarkListing}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readBookmarks;
   * ```
   */
  public static readonly readBookmarks: string;

  /**
   * Keeps a page as a bookmark at the top, or finds the one that has its address. It carries a {@link BookmarkPageRequest} and is answered with the {@link Bookmark}, or null when the address isn't one of the web or there is no room.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.addBookmark;
   * ```
   */
  public static readonly addBookmark: string;

  /**
   * Adds a folder at the end of another one. It carries a {@link BookmarkFolderRequest} and is answered with the new {@link Bookmark}, or null when there is no room, the other folder is gone or the new one would lie too deep.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.addBookmarkFolder;
   * ```
   */
  public static readonly addBookmarkFolder: string;

  /**
   * Gives a bookmark another name, address or folder. It carries a {@link BookmarkEditRequest} and is answered with whether it could, which it can't when the bookmark or the folder is gone, another one has the address or it isn't one of the web. Then nothing changes. What the person left alone keeps what another window gave it meanwhile.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.editBookmark;
   * ```
   */
  public static readonly editBookmark: string;

  /**
   * Moves a bookmark within its folder or to another one. It carries a {@link BookmarkMoveRequest} and is answered with whether it could, which it can't when one of them is gone or a folder would lie in itself or too deep.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.moveBookmark;
   * ```
   */
  public static readonly moveBookmark: string;

  /**
   * Removes a bookmark, a folder with all that lies in it. It carries a {@link BookmarkRequest} and is answered with whether it could, which it can't when the bookmark is gone or something else lies in the folder than the request names. Then nothing changes.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.removeBookmark;
   * ```
   */
  public static readonly removeBookmark: string;

  /**
   * Reads the tabs of their own that the person closed. It carries null and is answered with a {@link ClosedPageListing}.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readClosedPages;
   * ```
   */
  public static readonly readClosedPages: string;

  /**
   * Takes a closed tab out of the list so the window opens it again. It carries a {@link ClosedPageRequest} and is answered with the {@link ClosedPage} under a new instance, or null when it isn't there.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.reopenClosedPage;
   * ```
   */
  public static readonly reopenClosedPage: string;

  /**
   * Reads the kept groups of tabs.
   */
  public static readonly readTabGroups: string;

  /**
   * Keeps a group whose tabs are about to close.
   */
  public static readonly keepTabGroup: string;

  /**
   * Opens a kept group again, its pages under new instances, for the first window that asks. The group stays kept until that window finishes with
   * {@link BrowserMethods.finishTabGroup}, and asking again gives it the same instances.
   */
  public static readonly reopenTabGroup: string;

  /**
   * Says that the window has the tabs of the group it reopened, which is then kept no more.
   */
  public static readonly finishTabGroup: string;

  /**
   * Deletes a kept group, and answers whether it can come back.
   */
  public static readonly deleteTabGroup: string;

  /**
   * Keeps a deleted group again, as long as the app runs, and answers whether it is kept now.
   */
  public static readonly restoreTabGroup: string;

  /**
   * Opens one page of a kept group again, which stays in the group.
   */
  public static readonly openTabGroupPage: string;

  /**
   * Keeps the closed tab a {@link ClosedPageRequest} names for the app's next start, since the window closes with it. With null the window closes with no page of its own,
   * and a tab it had kept before is kept no more. It's answered with null.
   * The tab is kept no more once a window opens a tab, or when the window closed while others stayed open.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.keepLastPage;
   * ```
   */
  public static readonly keepLastPage: string;

  /**
   * Takes the tab that the app's last window closed with out of the closed ones, so the window opens it again: at the app's next start, or in that window itself once
   * it opens again. It carries nothing and is answered with the {@link ClosedPage} under a new instance, or null when there is none.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.reopenLastPage;
   * ```
   */
  public static readonly reopenLastPage: string;

  /**
   * Assign an open tab to a registered target at the observed generation.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.sharePageWithTarget;
   * ```
   */
  public static readonly sharePageWithTarget: string;

  /**
   * Read the target recipients of tabs held by the calling window.
   *
   * @example
   * ```ts
   * import { BrowserMethods } from "@noldova/browser.protocol";
   *
   * const name: string = BrowserMethods.readTargetShares;
   * ```
   */
  public static readonly readTargetShares: string;
}

/**
 * The person's Stop teammate or Take over on a page an agent acts on.
 */
export declare class PageStopRequest {
  /**
   * The page document's instance, a UUID in lowercase.
   */
  public readonly instance: string;

  /**
   * Whether the person takes the page over, which also refuses the later calls of the session that last acted on it and of every session opened for the same scope.
   */
  public readonly isTakingOver: boolean;

  /**
   * Creates the request.
   *
   * @param instance The page document's instance.
   * @param isTakingOver Whether the person takes the page over rather than only stopping its calls.
   *
   * @example
   * ```ts
   * import { PageStopRequest } from "@noldova/browser.protocol";
   *
   * const request: PageStopRequest = new PageStopRequest("0f8fad5b-d9cb-469f-a165-70867728950e", false);
   * ```
   */
  public constructor(instance: string, isTakingOver: boolean);

  /**
   * Reads the request from its wire form, `{ instance, isTakingOver }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, of the wrong type or not one of these two,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { PageStopRequest } from "@noldova/browser.protocol";
   *
   * const request: PageStopRequest = PageStopRequest.fromJson({ instance: "0f8fad5b-d9cb-469f-a165-70867728950e", isTakingOver: true });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageStopRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `instance` and `isTakingOver`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageStopRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageStopRequest("0f8fad5b-d9cb-469f-a165-70867728950e", true).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A page document the window part opened, as the runtime part keeps it.
 */
export declare class PageRecord {
  /**
   * The instance Noldova Desktop opened the document with, a UUID in lowercase.
   */
  public readonly instance: string;

  /**
   * The profile key of the workspace the page's view browses.
   */
  public readonly profileKey: string;

  /**
   * The address the page last showed, or empty before its first.
   */
  public readonly url: string;

  /**
   * The last icon as a bounded PNG data URL, absent when missing or invalid.
   */
  public readonly image?: string;

  /**
   * The title the tab last showed, absent without one.
   */
  public readonly title?: string;

  /**
   * Whether a page led the tab to its address on this computer or its network, not the person, so the tab comes back to it as a page's choice; absent when not.
   */
  public readonly isLed?: boolean;

  /**
   * Creates the record.
   *
   * @param instance The page document's instance.
   * @param profileKey The workspace's profile key.
   * @param url The address the page last showed, or empty before its first.
   * @param image The tab's PNG data URL, at most 21,870 characters.
   * @param title The title the tab last showed; an empty one counts as none.
   * @param isLed Whether a page led the tab to its address on this computer or its network; false by default.
   *
   * @example
   * ```ts
   * import { PageRecord } from "@noldova/browser.protocol";
   *
   * const record: PageRecord = new PageRecord("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", "");
   * ```
   */
  public constructor(instance: string, profileKey: string, url: string, image?: string, title?: string, isLed?: boolean);

  /**
   * Reads the record from its wire form, `{ instance, profileKey, url, image?, title?, isLed? }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The record.
   * @throws JsonException synchronously when the value isn't an object, a required field is missing, or a field is unknown or has the wrong type,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { PageRecord } from "@noldova/browser.protocol";
   *
   * const record: PageRecord = PageRecord.fromJson({ instance: "0f8fad5b-d9cb-469f-a165-70867728950e", profileKey: "folder-1", url: "https://example.com/" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageRecord;

  /**
   * Writes the record in its wire form.
   *
   * @returns A new JSON object with `instance`, `profileKey`, `url`, an optional `image` and an optional `title`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageRecord } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageRecord("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", "").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names a page document that is about to open, and the one it opens from.
 */
export declare class PageOpeningRequest {
  /**
   * The new page document's instance, a UUID in lowercase.
   */
  public readonly instance: string;

  /**
   * The instance of the page document it opens from, a UUID in lowercase.
   */
  public readonly opener: string;

  /**
   * Whether the page there opened it by itself, so no link the person pressed names its address.
   */
  public readonly isByPage: boolean;

  /**
   * Creates the request.
   *
   * @param instance The new page document's instance.
   * @param opener The instance of the page document it opens from.
   * @param isByPage Whether the page there opened it by itself; `false` by default.
   *
   * @example
   * ```ts
   * import { PageOpeningRequest } from "@noldova/browser.protocol";
   *
   * const request: PageOpeningRequest = new PageOpeningRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "0f8fad5b-d9cb-469f-a165-70867728950e");
   * ```
   */
  public constructor(instance: string, opener: string, isByPage?: boolean);

  /**
   * Reads the request from its wire form, `{ instance, opener, isByPage? }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request, its `isByPage` `false` when the wire form has none.
   * @throws JsonException synchronously when the value isn't an object, `instance` or `opener` is missing, or a field is of the wrong type or not one of these three,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { PageOpeningRequest } from "@noldova/browser.protocol";
   *
   * const request: PageOpeningRequest = PageOpeningRequest.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", opener: "0f8fad5b-d9cb-469f-a165-70867728950e" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageOpeningRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `instance` and `opener`, and `isByPage` when it is `true`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageOpeningRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageOpeningRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "0f8fad5b-d9cb-469f-a165-70867728950e").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names one page document.
 */
export declare class PageRequest {
  /**
   * The instance Noldova Desktop opened the document with.
   */
  public readonly instance: string;

  /**
   * Creates the request.
   *
   * @param instance The page document's instance.
   *
   * @example
   * ```ts
   * import { PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e");
   * ```
   */
  public constructor(instance: string);

  /**
   * Reads the request from its wire form, `{ instance }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request.
   * @throws JsonException synchronously when the value isn't an object, `instance` is missing or isn't a string, or it holds another
   * field, with the path of the field.
   *
   * @example
   * ```ts
   * import { PageRequest } from "@noldova/browser.protocol";
   *
   * const request: PageRequest = PageRequest.fromJson({ instance: "0f8fad5b-d9cb-469f-a165-70867728950e" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `instance`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageRequest("0f8fad5b-d9cb-469f-a165-70867728950e").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The agent whose call last acted on a page document, as the runtime part records it.
 */
export declare class PageAgent {
  /**
   * The page document's instance.
   */
  public readonly instance: string;

  /**
   * The agent's name as the app binds it to the session, or empty when the app binds none.
   */
  public readonly agentName: string;

  /**
   * Creates the record of the agent.
   *
   * @param instance The page document's instance.
   * @param agentName The agent's name, or empty.
   *
   * @example
   * ```ts
   * import { PageAgent } from "@noldova/browser.protocol";
   *
   * const agent: PageAgent = new PageAgent("0f8fad5b-d9cb-469f-a165-70867728950e", "Scout");
   * ```
   */
  public constructor(instance: string, agentName: string);

  /**
   * Reads the record from its wire form, `{ instance, agentName }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The record of the agent.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, isn't a string or isn't one of these two,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { PageAgent } from "@noldova/browser.protocol";
   *
   * const agent: PageAgent = PageAgent.fromJson({ instance: "0f8fad5b-d9cb-469f-a165-70867728950e", agentName: "" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageAgent;

  /**
   * Writes the record in its wire form.
   *
   * @returns A new JSON object with `instance` and `agentName`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageAgent } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageAgent("0f8fad5b-d9cb-469f-a165-70867728950e", "Scout").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The answer to a window reporting the page documents it has open.
 */
export declare class HeldPages {
  /**
   * The instances another window has, which stay that window's; the window shows no view of them until it claims them again.
   */
  public readonly refused: readonly string[];

  /**
   * The agent last on each page the window now holds, for the pages the module records one for.
   */
  public readonly agents: readonly PageAgent[];

  /**
   * Whether the window began with a tab that moved to it from another window, so it opens no tab of its own beside it.
   */
  public readonly hasArrived: boolean;

  /**
   * Creates the answer.
   *
   * @param refused The instances another window has; the answer keeps the array it is given.
   * @param agents The agent last on each held page the module records one for; the answer keeps the array it is given.
   * @param hasArrived Whether the window began with a tab that moved to it; `false` by default.
   *
   * @example
   * ```ts
   * import { HeldPages, PageAgent } from "@noldova/browser.protocol";
   *
   * const held: HeldPages = new HeldPages(["0f8fad5b-d9cb-469f-a165-70867728950e"], [new PageAgent("5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", "Scout")]);
   * const none: HeldPages = new HeldPages([], []);
   * ```
   */
  public constructor(refused: readonly string[], agents: readonly PageAgent[], hasArrived?: boolean);

  /**
   * Reads the answer from its wire form, `{ refused, agents, hasArrived? }`, where `agents` is an array of {@link PageAgent}'s wire forms.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, `refused` is missing or isn't an array of strings, `agents` is
   * missing or isn't an array of agents, `hasArrived` isn't a boolean, or it holds another field, with the path of the field or the item, such as `$.agents.0.agentName`.
   *
   * @example
   * ```ts
   * import { HeldPages } from "@noldova/browser.protocol";
   *
   * const held: HeldPages = HeldPages.fromJson({ refused: [], agents: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): HeldPages;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `refused`, `agents`, each agent in its wire form, and `hasArrived` when it is true.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { HeldPages } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new HeldPages([], []).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * One of the person's own tabs shared with one agent session: the tab's page document, the session, the agent's name, and the sites the
 * person let the session use with their sign-ins in that tab, for the share's life.
 */
export declare class PageShare {
  /**
   * The page document's instance, a UUID in lowercase.
   */
  public readonly instance: string;

  /**
   * The id of the agent session the tab is shared with, as the app's runtime opened it.
   */
  public readonly session: string;

  /**
   * The agent's name as the app gave it with the share, or empty.
   */
  public readonly agentName: string;

  /**
   * The origins the person let the session use in the tab, such as `https://mail.example.com`, in the order they were allowed.
   */
  public readonly sites: readonly string[];

  /**
   * Creates the share.
   *
   * @param instance The page document's instance.
   * @param session The session's id.
   * @param agentName The agent's name, or empty.
   * @param sites The origins the person allowed; the share keeps the array it is given.
   *
   * @example
   * ```ts
   * import { PageShare } from "@noldova/browser.protocol";
   *
   * const share: PageShare = new PageShare("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout",
   *   ["https://mail.example.com"]);
   * ```
   */
  public constructor(instance: string, session: string, agentName: string, sites: readonly string[]);

  /**
   * Reads the share from its wire form, `{ instance, session, agentName, sites }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The share.
   * @throws JsonException synchronously when the value isn't an object, a field is missing or of the wrong type, `sites` isn't an array of
   * strings, or it holds another field, with the path of the field or the item.
   *
   * @example
   * ```ts
   * import { PageShare } from "@noldova/browser.protocol";
   *
   * const share: PageShare = PageShare.fromJson({
   *   instance: "0f8fad5b-d9cb-469f-a165-70867728950e", session: "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", agentName: "Scout", sites: []
   * });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageShare;

  /**
   * Writes the share in its wire form.
   *
   * @returns A new JSON object with `instance`, `session`, `agentName` and a copy of `sites`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageShare } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageShare("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout", []).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Every tab shared with an agent session, which the runtime part sends with each change and answers when a window asks.
 */
export declare class PageShares {
  /**
   * The shares, one for each shared tab.
   */
  public readonly shares: readonly PageShare[];

  /**
   * Creates the list.
   *
   * @param shares The shares; the list keeps the array it is given.
   *
   * @example
   * ```ts
   * import { PageShare, PageShares } from "@noldova/browser.protocol";
   *
   * const shares: PageShares = new PageShares([new PageShare("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout", [])]);
   * const none: PageShares = new PageShares([]);
   * ```
   */
  public constructor(shares: readonly PageShare[]);

  /**
   * Reads the list from its wire form, `{ shares }`, where `shares` is an array of {@link PageShare}'s wire forms.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The list.
   * @throws JsonException synchronously when the value isn't an object, `shares` is missing or isn't an array of shares, or it holds another
   * field, with the path of the field or the item, such as `$.shares.0.session`.
   *
   * @example
   * ```ts
   * import { PageShares } from "@noldova/browser.protocol";
   *
   * const shares: PageShares = PageShares.fromJson({ shares: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageShares;

  /**
   * Writes the list in its wire form.
   *
   * @returns A new JSON object with `shares`, each share in its wire form.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageShares } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageShares([]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The person's own tabs that open only the workspace's sites because of an agent, which the runtime part sends with each change and answers
 * when a window asks. Every other tab of the person's own browsing opens any public site.
 */
export declare class ListedPages {
  /**
   * The page document instances of the person's tabs an agent acted in, from before its first action there until the person takes the tab
   * over, stops the agent, stops sharing or shares the tab with another; or, when the share ended without them, until their own next step there.
   */
  public readonly held: readonly string[];

  /**
   * The page document instances of the pages opened from those tabs, or from one of these pages, which keep to the sites as long as those do, or until the person's own next step there once those are no longer shared.
   */
  public readonly opened: readonly string[];

  /**
   * The page document instances of the tabs where the person is asked again whether a page may use something, whatever they answered before: those
   * an agent has controlled and those opened from one, for as long as the tab is there, and as a closed tab when it comes back.
   */
  public readonly asking: readonly string[];

  /**
   * Creates the lists.
   *
   * @param held The shared tabs an agent acted in; the object keeps the array it is given.
   * @param opened The pages opened from them; the object keeps the array it is given.
   * @param asking The tabs where the person is asked again; the object keeps the array it is given.
   *
   * @example
   * ```ts
   * import { ListedPages } from "@noldova/browser.protocol";
   *
   * const listed: ListedPages = new ListedPages(["0f8fad5b-d9cb-469f-a165-70867728950e"], ["7c9e6679-7425-40de-944b-e07fc1f90ae7"],
   *   ["0f8fad5b-d9cb-469f-a165-70867728950e", "7c9e6679-7425-40de-944b-e07fc1f90ae7"]);
   * ```
   */
  public constructor(held: readonly string[], opened: readonly string[], asking: readonly string[]);

  /**
   * Reads the lists from their wire form, `{ held, opened, asking }`, each an array of instances.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The lists.
   * @throws JsonException synchronously when the value isn't an object, a list is missing or isn't an array of strings, or it holds another
   * field, with the path of the field or the item, such as `$.held.0`.
   *
   * @example
   * ```ts
   * import { ListedPages } from "@noldova/browser.protocol";
   *
   * const listed: ListedPages = ListedPages.fromJson({ held: [], opened: [], asking: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): ListedPages;

  /**
   * Writes the lists in their wire form.
   *
   * @returns A new JSON object with `held`, `opened` and `asking`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { ListedPages } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new ListedPages([], [], []).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The person's choice to share one of their own tabs with an agent session, which the app's row in the page's share menu names.
 */
export declare class PageShareRequest {
  /**
   * The page document's instance, a UUID in lowercase.
   */
  public readonly instance: string;

  /**
   * The id of the agent session the tab is shared with.
   */
  public readonly session: string;

  /**
   * The agent's name, which the tab's row and the site's request show, or empty.
   */
  public readonly agentName: string;

  /**
   * Creates the request.
   *
   * @param instance The page document's instance.
   * @param session The session's id.
   * @param agentName The agent's name, or empty.
   *
   * @example
   * ```ts
   * import { PageShareRequest } from "@noldova/browser.protocol";
   *
   * const request: PageShareRequest = new PageShareRequest("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout");
   * ```
   */
  public constructor(instance: string, session: string, agentName: string);

  /**
   * Reads the request from its wire form, `{ instance, session, agentName }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, isn't a string or isn't one of these three,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { PageShareRequest } from "@noldova/browser.protocol";
   *
   * const request: PageShareRequest = PageShareRequest.fromJson({
   *   instance: "0f8fad5b-d9cb-469f-a165-70867728950e", session: "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", agentName: ""
   * });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageShareRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `instance`, `session` and `agentName`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageShareRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageShareRequest("0f8fad5b-d9cb-469f-a165-70867728950e", "8c4e6f1a-2b3d-4c5e-9f60-718293a4b5c6", "Scout").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names the page documents a window has open, shown or not.
 */
export declare class OpenPagesRequest {
  /**
   * The instances Noldova Desktop opened the documents with.
   */
  public readonly instances: readonly string[];

  /**
   * Creates the request.
   *
   * @param instances The instances; the request keeps the array it is given.
   *
   * @example
   * ```ts
   * import { OpenPagesRequest } from "@noldova/browser.protocol";
   *
   * const request: OpenPagesRequest = new OpenPagesRequest(["0f8fad5b-d9cb-469f-a165-70867728950e"]);
   * ```
   */
  public constructor(instances: readonly string[]);

  /**
   * Reads the request from its wire form, `{ instances }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request.
   * @throws JsonException synchronously when the value isn't an object, `instances` is missing or isn't an array of strings, or it holds
   * another field, with the path of the field or the item.
   *
   * @example
   * ```ts
   * import { OpenPagesRequest } from "@noldova/browser.protocol";
   *
   * const request: OpenPagesRequest = OpenPagesRequest.fromJson({ instances: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): OpenPagesRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `instances`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { OpenPagesRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new OpenPagesRequest([]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The answer to a window claiming a page document.
 */
export declare class PageClaim {
  /**
   * Whether the page is the asking window's now; false when another window has it.
   */
  public readonly isClaimed: boolean;

  /**
   * Whether the page was already the asking window's, as one it has open, shown or not.
   */
  public readonly isHere: boolean;

  /**
   * The page's record, when the window claimed it and the module keeps one; null otherwise.
   */
  public readonly record: PageRecord | null;

  /**
   * The name of the agent whose call last acted on the page, when the window claimed it and the module keeps one; null otherwise.
   */
  public readonly agentName: string | null;

  /**
   * Creates the answer.
   *
   * @param isClaimed Whether the page is the asking window's now.
   * @param isHere Whether the page was already the asking window's.
   * @param record The page's record, or null.
   * @param agentName The agent last on the page, or null.
   *
   * @example
   * ```ts
   * import { PageClaim } from "@noldova/browser.protocol";
   *
   * const claim: PageClaim = new PageClaim(true, false, null, null);
   * ```
   */
  public constructor(isClaimed: boolean, isHere: boolean, record: PageRecord | null, agentName: string | null);

  /**
   * Reads the answer from its wire form, `{ isClaimed, isHere, record, agentName }`, where `record` is a {@link PageRecord}'s wire form
   * or null and `agentName` a string or null; none of the four may be left out.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, of the wrong type or not one of these four,
   * or the record isn't a record, with the path of the field, such as `$.record.url`.
   *
   * @example
   * ```ts
   * import { PageClaim } from "@noldova/browser.protocol";
   *
   * const claim: PageClaim = PageClaim.fromJson({ isClaimed: false, isHere: false, record: null, agentName: null });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageClaim;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `isClaimed`, `isHere`, `record`, the record's wire form or null, and `agentName`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageClaim, PageRecord } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageClaim(true, true, new PageRecord("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", ""), "Scout").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A part of what a profile holds, which the person clears by itself.
 */
export declare const BrowsingDataPart: {
  /**
   * The pages the person visited in their own tabs and the tabs they closed.
   */
  readonly History: "History";

  /**
   * What the sites saved: cookies, sign-ins, stored data and files. What the person answered the sites stays.
   */
  readonly SiteData: "SiteData";

  /**
   * Only the sites' pictures, scripts and other files that a page loads from the disk the next time. The cookies, sign-ins and stored data stay.
   */
  readonly SavedFiles: "SavedFiles";

  /**
   * What the person answered the sites, such as an allowed camera, also when the answer was for once. The questions that are open end without an answer.
   */
  readonly Answers: "Answers";
};

/** One of the values of {@link BrowsingDataPart}. */
export type BrowsingDataPart = (typeof BrowsingDataPart)[keyof typeof BrowsingDataPart];

/**
 * The answer to a clearing that left something of the part itself, while everything the part takes along is gone, as the saved files are with what the sites saved.
 */
export declare class BrowsingDataLeft {
  /**
   * The part something is left of.
   */
  public readonly part: BrowsingDataPart;

  /**
   * Creates the answer.
   *
   * @param part The part something is left of.
   *
   * @example
   * ```ts
   * import { BrowsingDataLeft, BrowsingDataPart } from "@noldova/browser.protocol";
   *
   * const left: BrowsingDataLeft = new BrowsingDataLeft(BrowsingDataPart.SiteData);
   * ```
   */
  public constructor(part: BrowsingDataPart);

  /**
   * Reads the answer from its wire form, `{ part }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, `part` is missing or isn't a {@link BrowsingDataPart}, or it holds another field, with the
   * path of the field.
   *
   * @example
   * ```ts
   * import { BrowsingDataLeft } from "@noldova/browser.protocol";
   *
   * const left: BrowsingDataLeft = BrowsingDataLeft.fromJson({ part: "SiteData" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BrowsingDataLeft;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `part`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BrowsingDataLeft, BrowsingDataPart } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BrowsingDataLeft(BrowsingDataPart.SiteData).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names the part of a profile's browsing data that the person clears.
 */
export declare class BrowsingDataRequest {
  /**
   * The profile's key: a workspace's, or `links` for the person's own tabs, the only one with a history.
   */
  public readonly profileKey: string;

  /**
   * The part to clear.
   */
  public readonly part: BrowsingDataPart;

  /**
   * The time from which the history goes, in milliseconds since 1970, or null for all of it. Null for any other part.
   */
  public readonly since: number | null;

  /**
   * Creates the request.
   *
   * @param profileKey The profile's key.
   * @param part The part to clear.
   * @param since The time from which the history goes; all of it when omitted.
   *
   * @example
   * ```ts
   * import { BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
   *
   * const lastHour: BrowsingDataRequest = new BrowsingDataRequest("links", BrowsingDataPart.History, Date.now() - 3_600_000);
   * ```
   */
  public constructor(profileKey: string, part: BrowsingDataPart, since?: number | null);

  /**
   * Reads the request from its wire form, `{ profileKey, part, since }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request.
   * @throws JsonException synchronously when the value isn't an object, a field is missing or isn't of its type, `since` is a time for another part than the
   * history, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { BrowsingDataRequest } from "@noldova/browser.protocol";
   *
   * const request: BrowsingDataRequest = BrowsingDataRequest.fromJson({ profileKey: "folder-1", part: "SiteData", since: null });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BrowsingDataRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `profileKey`, `part` and `since`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BrowsingDataRequest("folder-1", BrowsingDataPart.SiteData).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Why the runtime part refused to allow an address the person typed.
 *
 * @example
 * ```ts
 * import { TypedAddressAnswerKind, TypedAddressRefusal, type TypedAddressAnswer } from "@noldova/browser.protocol";
 *
 * function isLocal(answer: TypedAddressAnswer): boolean {
 *   return answer.kind === TypedAddressAnswerKind.Refused && answer.reason === TypedAddressRefusal.Local;
 * }
 * ```
 */
export declare const TypedAddressRefusal: {
  /**
   * The text isn't a web address, such as words with spaces, wire value `"NotAnAddress"`.
   */
  readonly NotAnAddress: "NotAnAddress";

  /**
   * The address's scheme is neither `http:` nor `https:`, wire value `"NotWeb"`.
   */
  readonly NotWeb: "NotWeb";

  /**
   * The address is longer than 32,768 characters, wire value `"TooLong"`.
   */
  readonly TooLong: "TooLong";

  /**
   * The address carries a user name or a password, wire value `"Credentials"`.
   */
  readonly Credentials: "Credentials";

  /**
   * The address is on this machine or its local network, and the app's settings don't name its origin, wire value `"Local"`.
   */
  readonly Local: "Local";

  /**
   * The address is a link-local or unspecified one, which Browser opens only for the person's own tabs in an app that is a browser and has no agents, wire value `"NeverAllowed"`.
   */
  readonly NeverAllowed: "NeverAllowed";
};

/**
 * One of {@link TypedAddressRefusal}'s wire values: `"NotAnAddress"`, `"NotWeb"`, `"TooLong"`, `"Credentials"`, `"Local"` or `"NeverAllowed"`.
 */
export type TypedAddressRefusal = (typeof TypedAddressRefusal)[keyof typeof TypedAddressRefusal];

/**
 * An address the person typed in a pane, for the runtime part to allow.
 */
export declare class TypedAddressRequest {
  /**
   * The pane's profile key, which names its workspace.
   */
  public readonly profileKey: string;

  /**
   * The whole address the person typed, with its scheme.
   */
  public readonly url: string;

  /**
   * The instance of the page document the pane shows, or `null` when the pane shows none.
   * When an agent's call to that page starts while the request waits, the runtime part answers {@link TypedAddressLeft}.
   */
  public readonly instance: string | null;

  /**
   * Whether the person pressed a link to the address in the page rather than typed it.
   * A pressed address of a search engine doesn't join the sites of the person's own tabs, while a typed one does.
   */
  public readonly isPressed: boolean;

  /**
   * Whether the person opened an address on this computer or its network themselves, in an app that is a browser.
   * Such an address opens for that one load and never joins the workspace's sites.
   */
  public readonly opensLocal: boolean;

  /**
   * Creates the request.
   *
   * @param profileKey The pane's profile key.
   * @param url The whole address the person typed.
   * @param instance The instance of the page document the pane shows; `null` by default.
   * @param isPressed Whether the person pressed a link to the address rather than typed it; `false` by default.
   * @param opensLocal Whether the person opened an address on this computer or its network themselves; `false` by default.
   *
   * @example
   * ```ts
   * import { TypedAddressRequest } from "@noldova/browser.protocol";
   *
   * const request: TypedAddressRequest = new TypedAddressRequest("folder-1", "https://example.com/docs", "page-1");
   * ```
   */
  public constructor(profileKey: string, url: string, instance?: string | null, isPressed?: boolean, opensLocal?: boolean);

  /**
   * Reads the request from its wire form, `{ profileKey, url, instance?, isPressed?, opensLocal? }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request, its instance `null`, and `isPressed` and `opensLocal` `false`, when the wire form has none.
   * @throws JsonException synchronously when the value isn't an object, `profileKey` or `url` is missing, a field has another type or
   * isn't one of these five, with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedAddressRequest } from "@noldova/browser.protocol";
   *
   * const request: TypedAddressRequest = TypedAddressRequest.fromJson({ profileKey: "folder-1", url: "https://example.com/docs" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): TypedAddressRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `profileKey` and `url`, `instance` when it isn't `null`, and `isPressed` and `opensLocal` when they are `true`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { TypedAddressRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new TypedAddressRequest("folder-1", "https://example.com/docs").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A redirect of an address the person typed on a page, for the runtime part to let the page's view follow for that load only.
 */
export declare class TypedRedirectRequest {
  /**
   * The page document's instance, whose view follows the redirect.
   */
  public readonly instance: string;

  /**
   * The page's profile key, which names its workspace.
   */
  public readonly profileKey: string;

  /**
   * The redirect's whole address.
   */
  public readonly url: string;

  /**
   * Creates the request.
   *
   * @param instance The page document's instance.
   * @param profileKey The page's profile key.
   * @param url The redirect's whole address.
   *
   * @example
   * ```ts
   * import { TypedRedirectRequest } from "@noldova/browser.protocol";
   *
   * const request: TypedRedirectRequest = new TypedRedirectRequest("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", "https://www.example.com/");
   * ```
   */
  public constructor(instance: string, profileKey: string, url: string);

  /**
   * Reads the request from its wire form, `{ instance, profileKey, url }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The request.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, isn't a string or isn't one of these three,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedRedirectRequest } from "@noldova/browser.protocol";
   *
   * const request: TypedRedirectRequest = TypedRedirectRequest.fromJson({ instance: "0f8fad5b-d9cb-469f-a165-70867728950e", profileKey: "folder-1", url: "https://www.example.com/" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): TypedRedirectRequest;

  /**
   * Writes the request in its wire form.
   *
   * @returns A new JSON object with `instance`, `profileKey` and `url`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { TypedRedirectRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new TypedRedirectRequest("0f8fad5b-d9cb-469f-a165-70867728950e", "folder-1", "https://www.example.com/").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The runtime part allowed the typed address's origin in the workspace, and the pane may go there.
 */
export declare class TypedAddressAllowed {
  /**
   * Marks this answer in a {@link TypedAddressAnswer}, always `Allowed`.
   */
  public readonly kind: typeof TypedAddressAnswerKind.Allowed;

  /**
   * The origin now allowed, such as `https://example.com`.
   */
  public readonly origin: string;

  /**
   * Creates the answer.
   *
   * @param origin The origin now allowed.
   *
   * @example
   * ```ts
   * import { TypedAddressAllowed } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressAllowed = new TypedAddressAllowed("https://example.com");
   * ```
   */
  public constructor(origin: string);

  /**
   * Reads the answer from its wire form, `{ kind: "Allowed", origin }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, its kind isn't `Allowed`, `origin` is missing or isn't a string,
   * or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedAddressAllowed } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressAllowed = TypedAddressAllowed.fromJson({ kind: "Allowed", origin: "https://example.com" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): TypedAddressAllowed;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `kind` and `origin`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { TypedAddressAllowed } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new TypedAddressAllowed("https://example.com").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The runtime part's answer to a {@link TypedAddressRequest} whose pane's page an agent's call started on while the request waited: the
 * person's address is left, and the pane goes nowhere.
 */
export declare class TypedAddressLeft {
  /**
   * Marks this answer in a {@link TypedAddressAnswer}, always `Left`.
   */
  public readonly kind: typeof TypedAddressAnswerKind.Left;

  /**
   * Creates the answer.
   *
   * @example
   * ```ts
   * import { TypedAddressLeft } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressLeft = new TypedAddressLeft();
   * ```
   */
  public constructor();

  /**
   * Reads the answer from its wire form, `{ kind: "Left" }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, its kind is missing or isn't `Left`, or it holds another field,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedAddressLeft } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressLeft = TypedAddressLeft.fromJson({ kind: "Left" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): TypedAddressLeft;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `kind`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { TypedAddressLeft } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new TypedAddressLeft().toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The runtime part refused the typed address, allowed nothing, and the pane doesn't go there.
 */
export declare class TypedAddressRefused {
  /**
   * Marks this answer in a {@link TypedAddressAnswer}, always `Refused`.
   */
  public readonly kind: typeof TypedAddressAnswerKind.Refused;

  /**
   * Why the address was refused.
   */
  public readonly reason: TypedAddressRefusal;

  /**
   * Creates the answer.
   *
   * @param reason Why the address was refused.
   *
   * @example
   * ```ts
   * import { TypedAddressRefusal, TypedAddressRefused } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressRefused = new TypedAddressRefused(TypedAddressRefusal.Local);
   * ```
   */
  public constructor(reason: TypedAddressRefusal);

  /**
   * Reads the answer from its wire form, `{ kind: "Refused", reason }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, its kind isn't `Refused`, `reason` is missing or isn't one of
   * {@link TypedAddressRefusal}'s values, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedAddressRefused } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressRefused = TypedAddressRefused.fromJson({ kind: "Refused", reason: "NotWeb" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): TypedAddressRefused;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `kind` and `reason`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { TypedAddressRefusal, TypedAddressRefused } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new TypedAddressRefused(TypedAddressRefusal.TooLong).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Which answer the runtime part gave to an {@link TypedAddressRequest}, which marks a {@link TypedAddressAnswer}.
 *
 * @example
 * ```ts
 * import { TypedAddressAnswerKind, type TypedAddressAnswer } from "@noldova/browser.protocol";
 *
 * function describe(answer: TypedAddressAnswer): string {
 *   if (answer.kind === TypedAddressAnswerKind.Allowed)
 *     return answer.origin;
 *   return answer.kind === TypedAddressAnswerKind.Refused ? answer.reason : "left";
 * }
 * ```
 */
export declare const TypedAddressAnswerKind: {
  /**
   * The origin is allowed: an {@link TypedAddressAllowed}, wire value `"Allowed"`.
   */
  readonly Allowed: "Allowed";

  /**
   * The address is refused: an {@link TypedAddressRefused}, wire value `"Refused"`.
   */
  readonly Refused: "Refused";

  /**
   * An agent's call to the pane's page started while the request waited, so the person's address is left: an {@link TypedAddressLeft},
   * wire value `"Left"`.
   */
  readonly Left: "Left";
};

/**
 * One of {@link TypedAddressAnswerKind}'s wire values: `"Allowed"`, `"Refused"` or `"Left"`.
 */
export type TypedAddressAnswerKind = (typeof TypedAddressAnswerKind)[keyof typeof TypedAddressAnswerKind];

/**
 * The runtime part's answer to a {@link TypedAddressRequest}: allowed with the origin, refused with the reason, or left to an agent's call.
 *
 * @example
 * ```ts
 * import { TypedAddressAnswerKind, type TypedAddressAnswer } from "@noldova/browser.protocol";
 *
 * function describe(answer: TypedAddressAnswer): string {
 *   if (answer.kind === TypedAddressAnswerKind.Allowed)
 *     return answer.origin;
 *   return answer.kind === TypedAddressAnswerKind.Refused ? answer.reason : "left";
 * }
 * ```
 */
export declare type TypedAddressAnswer = TypedAddressAllowed | TypedAddressRefused | TypedAddressLeft;

/**
 * Reads a {@link TypedAddressAnswer} from its wire form, by its kind.
 */
export declare class TypedAddressAnswerReader {
  /**
   * Reads the answer, a {@link TypedAddressAllowed} for the kind `Allowed`, a {@link TypedAddressRefused} for `Refused` and a
   * {@link TypedAddressLeft} for `Left`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer of its kind.
   * @throws JsonException synchronously when the value isn't an object, its kind is missing or none of `Allowed`, `Refused` and `Left`,
   * or it isn't an answer of that kind, with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedAddressAnswerReader, type TypedAddressAnswer } from "@noldova/browser.protocol";
   *
   * const answer: TypedAddressAnswer = TypedAddressAnswerReader.read({ kind: "Refused", reason: "Local" });
   * ```
   */
  public static read(value: unknown, path?: string): TypedAddressAnswer;
}

/**
 * What an agent does on a page.
 *
 * @example
 * ```ts
 * import { PageAction, type PageActivity } from "@noldova/browser.protocol";
 *
 * function isAiming(activity: PageActivity): boolean {
 *   return activity.action === PageAction.Clicking || activity.action === PageAction.Typing;
 * }
 * ```
 */
export declare const PageAction: {
  /**
   * It moves the page to an address, or back, forward or reload, wire value `"Navigating"`.
   */
  readonly Navigating: "Navigating";

  /**
   * It reads the page, wire value `"Reading"`.
   */
  readonly Reading: "Reading";

  /**
   * It clicks an element, wire value `"Clicking"`.
   */
  readonly Clicking: "Clicking";

  /**
   * It types into an element, wire value `"Typing"`.
   */
  readonly Typing: "Typing";

  /**
   * It presses a key, wire value `"PressingKey"`.
   */
  readonly PressingKey: "PressingKey";

  /**
   * It waits for something on the page, wire value `"Waiting"`.
   */
  readonly Waiting: "Waiting";
};

/**
 * One of {@link PageAction}'s wire values: `"Navigating"`, `"Reading"`, `"Clicking"`, `"Typing"`, `"PressingKey"` or `"Waiting"`.
 */
export type PageAction = (typeof PageAction)[keyof typeof PageAction];

/**
 * Where an agent's control of a page stands.
 *
 * @example
 * ```ts
 * import { PageActivityState, type PageActivity } from "@noldova/browser.protocol";
 *
 * function isOver(activity: PageActivity): boolean {
 *   return activity.state === PageActivityState.Ended;
 * }
 * ```
 */
export declare const PageActivityState: {
  /**
   * One of the agent's calls works on the page, wire value `"Acting"`.
   */
  readonly Acting: "Acting";

  /**
   * One of the agent's calls waits for the person to answer its permission request, wire value `"Asking"`.
   */
  readonly Asking: "Asking";

  /**
   * The agent controls the page, and none of its calls runs, wire value `"Idle"`.
   */
  readonly Idle: "Idle";

  /**
   * The agent's control is over: it closed the page, the person took over or stopped it, or its session ended, wire value `"Ended"`.
   */
  readonly Ended: "Ended";
};

/**
 * One of {@link PageActivityState}'s wire values: `"Acting"`, `"Asking"`, `"Idle"` or `"Ended"`.
 */
export type PageActivityState = (typeof PageActivityState)[keyof typeof PageActivityState];

/**
 * A rectangle in a page's viewport, in CSS pixels from its top left corner.
 */
export declare class PageBox {
  /**
   * The left edge, a finite number.
   */
  public readonly x: number;

  /**
   * The top edge, a finite number.
   */
  public readonly y: number;

  /**
   * The width, a finite number of zero or more.
   */
  public readonly width: number;

  /**
   * The height, a finite number of zero or more.
   */
  public readonly height: number;

  /**
   * Creates the box.
   *
   * @param x The left edge, any finite number.
   * @param y The top edge, any finite number.
   * @param width The width, finite and zero or more.
   * @param height The height, finite and zero or more.
   * @throws ArgumentException synchronously when an edge isn't finite, or the width or the height isn't finite or is below zero,
   * naming the parameter.
   *
   * @example
   * ```ts
   * import { PageBox } from "@noldova/browser.protocol";
   *
   * const box: PageBox = new PageBox(120, 340, 96, 32);
   * const line: PageBox = new PageBox(-8, 0, 0, 12);
   * ```
   */
  public constructor(x: number, y: number, width: number, height: number);

  /**
   * Reads the box from its wire form, `{ x, y, width, height }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The box.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, isn't a number or isn't one of these four,
   * or the width or the height is below zero, with the path of the field, such as `$.box.width`.
   *
   * @example
   * ```ts
   * import { PageBox } from "@noldova/browser.protocol";
   *
   * const box: PageBox = PageBox.fromJson({ x: 120, y: 340, width: 96, height: 32 });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageBox;

  /**
   * Tells whether another box has the same edges and size.
   *
   * @param box The other box.
   * @returns True when its `x`, `y`, `width` and `height` all equal this box's.
   *
   * @example
   * ```ts
   * import { PageBox } from "@noldova/browser.protocol";
   *
   * const isSame: boolean = new PageBox(1, 2, 3, 4).isSame(new PageBox(1, 2, 3, 5));
   * ```
   */
  public isSame(box: PageBox): boolean;

  /**
   * Writes the box in its wire form.
   *
   * @returns A new JSON object with `x`, `y`, `width` and `height`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageBox } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageBox(120, 340, 96, 32).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A point in a page's viewport, in CSS pixels from its top left corner.
 */
export declare class PagePoint {
  /**
   * The distance from the left edge, a finite number.
   */
  public readonly x: number;

  /**
   * The distance from the top edge, a finite number.
   */
  public readonly y: number;

  /**
   * Creates the point.
   *
   * @param x The distance from the left edge, any finite number.
   * @param y The distance from the top edge, any finite number.
   * @throws ArgumentException synchronously when a coordinate isn't finite, naming the parameter.
   *
   * @example
   * ```ts
   * import { PagePoint } from "@noldova/browser.protocol";
   *
   * const point: PagePoint = new PagePoint(168, 356);
   * ```
   */
  public constructor(x: number, y: number);

  /**
   * Reads the point from its wire form, `{ x, y }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The point.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, isn't a number or isn't one of these two,
   * with the path of the field.
   *
   * @example
   * ```ts
   * import { PagePoint } from "@noldova/browser.protocol";
   *
   * const point: PagePoint = PagePoint.fromJson({ x: 168, y: 356 });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PagePoint;

  /**
   * Writes the point in its wire form.
   *
   * @returns A new JSON object with `x` and `y`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PagePoint } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PagePoint(168, 356).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * An agent's control of a page document, from its first call on the page until it closes the page, the person takes over or stops it, or its session ends,
 * as the runtime part reports it to every window.
 */
export declare class PageActivity {
  /**
   * The page document's instance.
   */
  public readonly instance: string;

  /**
   * The control's own id, a UUID in lowercase, the same in each event of the control.
   */
  public readonly activity: string;

  /**
   * The agent's name as the app binds it to the session, or empty when the app binds none.
   */
  public readonly agentName: string;

  /**
   * What the running call does on the page, or what the last one did while none runs.
   */
  public readonly action: PageAction;

  /**
   * Where the control stands.
   */
  public readonly state: PageActivityState;

  /**
   * The element the call acts on, once the call knows it, or null.
   */
  public readonly box: PageBox | null;

  /**
   * Where a click lands, once the call knows it, or null.
   */
  public readonly point: PagePoint | null;

  /**
   * In a navigation's end, the address it didn't open and why, or null.
   */
  public readonly refusal: PageRefusal | null;

  /**
   * In a typing or key press's end, true when the person chose to do it themself, so the window that holds the page brings it to them,
   * focused on the field; false otherwise.
   */
  public readonly isHandedOver: boolean;

  /**
   * Creates the activity.
   *
   * @param instance The page document's instance.
   * @param activity The control's own id.
   * @param agentName The agent's name, or empty.
   * @param action What the running call does, or what the last one did.
   * @param state Where the control stands.
   * @param box The element the call acts on, or null.
   * @param point Where a click lands, or null.
   * @param refusal The address a navigation didn't open, or null.
   * @param isHandedOver Whether the person chose to type or press the key themself.
   *
   * @example
   * ```ts
   * import { PageAction, PageActivity, PageActivityState } from "@noldova/browser.protocol";
   *
   * const activity: PageActivity = new PageActivity("0f8fad5b-d9cb-469f-a165-70867728950e", "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", "Scout",
   *   PageAction.Typing, PageActivityState.Asking, null, null, null, false);
   * ```
   */
  public constructor(
    instance: string,
    activity: string,
    agentName: string,
    action: PageAction,
    state: PageActivityState,
    box: PageBox | null,
    point: PagePoint | null,
    refusal: PageRefusal | null,
    isHandedOver: boolean);

  /**
   * Reads the activity from its wire form, `{ instance, activity, agentName, action, state, box, point, refusal, isHandedOver }`, where
   * `box`, `point` and `refusal` are each their class's wire form or null, and none of the nine may be left out.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The activity.
   * @throws JsonException synchronously when the value isn't an object, a field is missing, of the wrong type, not one of the nine or
   * not one of its enum's values, or the box, the point or the refusal isn't one, with the path of the field, such as `$.refusal.origin`.
   *
   * @example
   * ```ts
   * import { PageActivity } from "@noldova/browser.protocol";
   *
   * const activity: PageActivity = PageActivity.fromJson({
   *   instance: "0f8fad5b-d9cb-469f-a165-70867728950e", activity: "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", agentName: "", action: "Reading",
   *   state: "Ended", box: null, point: null, refusal: null, isHandedOver: false
   * });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageActivity;

  /**
   * Writes the activity in its wire form.
   *
   * @returns A new JSON object with all nine fields, `box`, `point` and `refusal` as their wire forms or null.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageAction, PageActivity, PageActivityState, PageBox } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageActivity("0f8fad5b-d9cb-469f-a165-70867728950e", "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", "Scout",
   *   PageAction.Clicking, PageActivityState.Asking, new PageBox(120, 340, 96, 32), null, null, false).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Why an agent's navigation didn't open its address.
 *
 * @example
 * ```ts
 * import { PageRefusalCause, type PageRefusal } from "@noldova/browser.protocol";
 *
 * function canAllow(refusal: PageRefusal): boolean {
 *   return refusal.cause === PageRefusalCause.Denied;
 * }
 * ```
 */
export declare const PageRefusalCause: {
  /**
   * The person denied its site, wire value `"Denied"`.
   */
  readonly Denied: "Denied";

  /**
   * The site is allowed, but its name wasn't found or leads to this computer or its network, wire value `"Name"`.
   */
  readonly Name: "Name";
};

/**
 * One of {@link PageRefusalCause}'s wire values: `"Denied"` or `"Name"`.
 */
export type PageRefusalCause = (typeof PageRefusalCause)[keyof typeof PageRefusalCause];

/**
 * An address an agent's navigation didn't open: the person denied its site, which the page then offers to allow, or its name can't be opened.
 */
export declare class PageRefusal {
  /**
   * The address the navigation would have opened, an `http:` or `https:` address.
   */
  public readonly url: string;

  /**
   * Its origin.
   */
  public readonly origin: string;

  /**
   * Why it didn't open.
   */
  public readonly cause: PageRefusalCause;

  /**
   * Creates the refusal.
   *
   * @param url The address, an `http:` or `https:` address.
   * @param origin The address's origin, exactly as `URL` gives it.
   * @param cause Why it didn't open; `Denied` by default.
   * @throws ArgumentException synchronously when the address isn't an `http:` or `https:` address, naming `url`, or the origin isn't its
   * origin, naming `origin`.
   *
   * @example
   * ```ts
   * import { PageRefusal } from "@noldova/browser.protocol";
   *
   * const refusal: PageRefusal = new PageRefusal("https://docs.example.com/pricing", "https://docs.example.com");
   * ```
   */
  public constructor(url: string, origin: string, cause?: PageRefusalCause);

  /**
   * Reads the refusal from its wire form, `{ url, origin }`, with `cause` when the person didn't deny the site.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The refusal.
   * @throws JsonException synchronously when the value isn't an object, `url` or `origin` is missing or isn't a string, a field isn't one of
   * these three, the address isn't a web address, the origin isn't its origin or the cause isn't one of the enum's values, with the path of the field.
   *
   * @example
   * ```ts
   * import { PageRefusal } from "@noldova/browser.protocol";
   *
   * const refusal: PageRefusal = PageRefusal.fromJson({ url: "https://docs.example.com/pricing", origin: "https://docs.example.com" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageRefusal;

  /**
   * Writes the refusal in its wire form.
   *
   * @returns A new JSON object with `url` and `origin`, and `cause` unless it is `Denied`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageRefusal } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageRefusal("https://docs.example.com/pricing", "https://docs.example.com").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * What kind of address a URL's host is, judged without resolving it.
 *
 * @example
 * ```ts
 * import { AddressKind, AddressKinds } from "@noldova/browser.protocol";
 *
 * const isLoopback: boolean = AddressKinds.ofHost("127.0.0.1") === AddressKind.Loopback;
 * ```
 */
export declare const AddressKind: {
  /**
   * Any other host, such as a name on the network or a public IP address, wire value `"Public"`.
   */
  readonly Public: "Public";

  /**
   * `localhost`, a name that ends in `.localhost`, or an address on this computer, such as `127.0.0.1` or `[::1]`, wire value `"Loopback"`.
   */
  readonly Loopback: "Loopback";

  /**
   * An address on a private network, such as `192.168.1.20`, `10.0.0.1`, `100.64.0.1` or `[fd12::1]`, wire value `"Private"`.
   */
  readonly Private: "Private";

  /**
   * A link-local address, such as `169.254.169.254` or `[fe80::1]`, which Browser opens only for the person's own tabs in an app that is a browser and has no agents, wire value `"LinkLocal"`.
   */
  readonly LinkLocal: "LinkLocal";

  /**
   * An address of no host, such as `0.0.0.0` or `[::]`, which Browser opens only for the person's own tabs in an app that is a browser and has no agents, wire value `"Unspecified"`.
   */
  readonly Unspecified: "Unspecified";
};

/**
 * One of {@link AddressKind}'s wire values: `"Public"`, `"Loopback"`, `"Private"`, `"LinkLocal"` or `"Unspecified"`.
 */
export type AddressKind = (typeof AddressKind)[keyof typeof AddressKind];

/**
 * The address kinds of URL hosts, as the browser module judges a typed address and the sites on this computer or network.
 */
export declare class AddressKinds {
  /**
   * Tells what kind of address a host is. An IPv6 address that carries an IPv4 one, mapped, compatible or NAT64, is judged as that IPv4 address.
   *
   * @param hostname A URL's `hostname`, which the URL parser writes in its canonical form: an IPv4 address as four decimal parts, whatever form it was typed in, and an IPv6 one in brackets.
   * @returns The host's {@link AddressKind}.
   * @example
   * ```ts
   * import { AddressKinds } from "@noldova/browser.protocol";
   *
   * AddressKinds.ofHost(new URL("http://0x7f.0.0.1:4173/").hostname);
   * ```
   */
  public static ofHost(hostname: string): AddressKind;
}

/**
 * The limits on addresses that the browser module's parts share.
 */
export declare class AddressLimits {
  /**
   * The most characters a URL may have, as Noldova Desktop limits an address a view opens: a tool's URL, a typed address, and a page's own
   * refused navigation that the workspace's site list could explain.
   *
   * @example
   * ```ts
   * import { AddressLimits } from "@noldova/browser.protocol";
   *
   * const fits: boolean = "https://example.com/".length <= AddressLimits.maximumUrlLength;
   * ```
   */
  public static readonly maximumUrlLength: number;
}

/**
 * The sites the setting Sites on this computer or network, `browser.localSites`, names, read from its text.
 * The runtime part allows their origins, and Settings refuses the entries it leaves out.
 */
export declare class LocalSites {
  /**
   * The origins read, each once, in the URL parser's form: lower case, with a default port left out.
   */
  public readonly origins: readonly string[];

  /**
   * The places, from 1, of the entries left out, among the entries that aren't blank.
   */
  public readonly ignored: readonly number[];

  /**
   * The entries left out, as the person wrote them, trimmed.
   */
  public readonly ignoredEntries: readonly string[];

  private constructor();

  /**
   * Reads the setting's text: `http:` or `https:` origins alone separated by commas, whose host is `localhost`, a name that ends in `.localhost`, or a loopback or private IP address.
   * Blanks and spaces are ignored; any other entry, with a path, query, fragment, user or password, another scheme, another host, or a host that holds a `*` or an empty label, is left out.
   *
   * @param text The setting's text.
   * @returns The sites it names and the entries it leaves out.
   * @example
   * ```ts
   * import { LocalSites } from "@noldova/browser.protocol";
   *
   * const sites: LocalSites = LocalSites.read("http://127.0.0.1:4173, http://0.0.0.0:3000");
   * ```
   */
  public static read(text: string): LocalSites;
}

/**
 * The function the runtime part's risk check runs on an element, with `Runtime.callFunctionOn` by the element's object in the module's own
 * isolated world of the main frame, so the page's own script can't change what it reads; `webViews.json` pins it, so Noldova Desktop's host
 * refuses any other function.
 * It reads only what the page's markup holds, never a field's value, and changes nothing.
 * Given false, it returns by value the names and attributes of the element and of each node above it to the document, through shadow roots,
 * closed ones too, or no path for an element outside the main frame's document; the elements that name the element's form by its id with
 * their `form` attribute; the form's name; and the document's title and base URL.
 * A label, or anything inside one but a link, a button or another field, gives these facts of the control it activates instead of its own.
 * Given true, it returns the element's form itself, the nearest form above it or the one its `form` attribute names, or null, so the runtime
 * part can read the form's whole subtree with `DOM.describeNode`, which, unlike the function, enters closed shadow roots.
 * Given anything else, it returns null.
 */
export declare class ElementFactsScript {
  /**
   * The function's text, which takes one argument, whether to return the element's form rather than its facts, and runs on the element.
   *
   * @example
   * ```ts
   * import { ElementFactsScript } from "@noldova/browser.protocol";
   *
   * const declaration: string = ElementFactsScript.functionDeclaration;
   * ```
   */
  public static readonly functionDeclaration: string;
}

/**
 * The function that tells the runtime part when a frame's page may have moved an element, which the runtime part runs with
 * `Runtime.callFunctionOn` in the module's own isolated world of each frame, and which `webViews.json` pins, so Noldova Desktop's host refuses
 * any other function.
 * While heard, a scroll, a resize, a pinch zoom, a change to the document, a loaded image or font and an ended transition or animation call
 * the world's binding once a frame at most, with no data.
 */
export declare class PageChangeScript {
  /**
   * The isolated world's name, which `webViews.json` pins for `Page.createIsolatedWorld` and `Runtime.addBinding`.
   *
   * @example
   * ```ts
   * import { PageChangeScript } from "@noldova/browser.protocol";
   *
   * const world: string = PageChangeScript.worldName;
   * ```
   */
  public static readonly worldName: string;

  /**
   * The binding's name, which `webViews.json` pins for `Runtime.addBinding`; each call of it is a `Runtime.bindingCalled` event.
   *
   * @example
   * ```ts
   * import { PageChangeScript } from "@noldova/browser.protocol";
   *
   * const binding: string = PageChangeScript.bindingName;
   * ```
   */
  public static readonly bindingName: string;

  /**
   * The function's text, which takes true to start hearing the page and false to stop, and returns true, or false for any other argument
   * or a world without the binding.
   *
   * @example
   * ```ts
   * import { PageChangeScript } from "@noldova/browser.protocol";
   *
   * const declaration: string = PageChangeScript.functionDeclaration;
   * ```
   */
  public static readonly functionDeclaration: string;
}

/**
 * Whether the ad blocker works on a page.
 */
export declare const BlockingState: {
  /**
   * It blocks ads and trackers on the page.
   */
  readonly On: "On";

  /**
   * The person turned it off for the page's site.
   */
  readonly SiteOff: "SiteOff";

  /**
   * The person turned it off in Settings.
   */
  readonly Off: "Off";

  /**
   * It has no filter lists yet, such as before their first download ends.
   */
  readonly NoLists: "NoLists";
};

/** One of the values of {@link BlockingState}. */
export type BlockingState = (typeof BlockingState)[keyof typeof BlockingState];

/**
 * A host whose requests the ad blocker blocked on a page.
 */
export declare class BlockedHost {
  /**
   * The host.
   */
  public readonly host: string;

  /**
   * How many of its requests were blocked.
   */
  public readonly count: number;

  /**
   * Creates the message.
   *
   * @param host The host.
   * @param count How many of its requests were blocked.
   *
   * @example
   * ```ts
   * import { BlockedHost } from "@noldova/browser.protocol";
   *
   * const message: BlockedHost = new BlockedHost("ads.example", 3);
   * ```
   */
  public constructor(host: string, count: number);

  /**
   * Reads the message from its wire form, `{ host, count }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BlockedHost } from "@noldova/browser.protocol";
   *
   * const read: BlockedHost = BlockedHost.fromJson(new BlockedHost("ads.example", 3).toJson());
   * ```
   */
  public static fromJson(value: unknown, path?: string): BlockedHost;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BlockedHost } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BlockedHost("ads.example", 3).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * What the ad blocker did on a page document since the page began to load, and whether cross-site tracking is stopped there.
 */
export declare class PageBlocking {
  /**
   * The page document's instance.
   */
  public readonly instance: string;

  /**
   * Whether it works on the page.
   */
  public readonly state: BlockingState;

  /**
   * How many requests it blocked.
   */
  public readonly count: number;

  /**
   * The hosts of the blocked requests, each with its count.
   */
  public readonly hosts: readonly BlockedHost[];

  /**
   * Whether the person has cross-site tracking stopped for the page.
   */
  public readonly tracking: BlockingState;

  /**
   * Whether the page has to load again before it surely goes by that choice, which a page takes as it loads.
   */
  public readonly isTrackingPending: boolean;

  /**
   * Creates the message.
   *
   * @param instance The page document's instance.
   * @param state Whether it works on the page.
   * @param count How many requests it blocked.
   * @param hosts The hosts of the blocked requests.
   * @param tracking Whether the person has cross-site tracking stopped for the page.
   * @param isTrackingPending Whether the page has to load again before it surely goes by that choice.
   *
   * @example
   * ```ts
   * import { BlockingState, PageBlocking } from "@noldova/browser.protocol";
   *
   * const message: PageBlocking = new PageBlocking("0f8fad5b-d9cb-469f-a165-70867728950e", BlockingState.On, 0, [], BlockingState.On, false);
   * ```
   */
  public constructor(instance: string, state: BlockingState, count: number, hosts: readonly BlockedHost[], tracking: BlockingState, isTrackingPending: boolean);

  /**
   * Reads the message from its wire form, `{ instance, state, count, hosts, tracking, isTrackingPending }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BlockingState, PageBlocking } from "@noldova/browser.protocol";
   *
   * const read: PageBlocking = PageBlocking.fromJson(new PageBlocking("0f8fad5b-d9cb-469f-a165-70867728950e", BlockingState.On, 0, [], BlockingState.On, false).toJson());
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageBlocking;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BlockingState, PageBlocking } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageBlocking("0f8fad5b-d9cb-469f-a165-70867728950e", BlockingState.On, 0, [], BlockingState.On, false).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The state of the filter lists the ad blocker works from.
 */
export declare class FilterLists {
  /**
   * The lists' titles.
   */
  public readonly titles: readonly string[];

  /**
   * When they were last updated, in milliseconds since 1970, or `null` before their first download.
   */
  public readonly updatedAt: number | null;

  /**
   * Whether an update runs.
   */
  public readonly isUpdating: boolean;

  /**
   * Whether the last update failed or missed a list, so what it missed stays as it was.
   */
  public readonly hasFailed: boolean;

  /**
   * Whether pages go without the scriptlets, though the person wants them, since the lists in use were prepared without them.
   */
  public readonly lacksScriptlets: boolean;

  /**
   * Creates the message.
   *
   * @param titles The lists' titles.
   * @param updatedAt When they were last updated, or `null`.
   * @param isUpdating Whether an update runs.
   * @param hasFailed Whether the last update failed.
   * @param lacksScriptlets Whether the scriptlets the person wants are missing.
   *
   * @example
   * ```ts
   * import { FilterLists } from "@noldova/browser.protocol";
   *
   * const message: FilterLists = new FilterLists(["EasyList"], null, true, false, false);
   * ```
   */
  public constructor(titles: readonly string[], updatedAt: number | null, isUpdating: boolean, hasFailed: boolean, lacksScriptlets: boolean);

  /**
   * Reads the message from its wire form, `{ titles, updatedAt, isUpdating, hasFailed, lacksScriptlets }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { FilterLists } from "@noldova/browser.protocol";
   *
   * const read: FilterLists = FilterLists.fromJson(new FilterLists(["EasyList"], null, true, false, false).toJson());
   * ```
   */
  public static fromJson(value: unknown, path?: string): FilterLists;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { FilterLists } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new FilterLists(["EasyList"], null, true, false, false).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The sites a setting names: hosts separated by commas, each with its subdomains.
 */
export declare class SiteList {
  /**
   * The hosts, in order and each once.
   */
  public readonly hosts: readonly string[];

  /**
   * The places, from 1, of the entries that aren't hosts.
   */
  public readonly ignored: readonly number[];

  /**
   * The entries that aren't hosts.
   */
  public readonly ignoredEntries: readonly string[];

  private constructor();

  /**
   * Reads the setting's text.
   *
   * @param text The text.
   * @returns The sites.
   *
   * @example
   * ```ts
   * import { SiteList } from "@noldova/browser.protocol";
   *
   * const sites: SiteList = SiteList.read("example.com, docs.example.net");
   * ```
   */
  public static read(text: string): SiteList;

  /**
   * Gives the host a list can hold for a page.
   *
   * @param url The page's address.
   * @returns The host, or `null` when the address isn't http or https or its host can't be in a list, as an IPv6 address can't.
   *
   * @example
   * ```ts
   * import { SiteList } from "@noldova/browser.protocol";
   *
   * const site: string | null = SiteList.siteOf("https://example.com/a");
   * ```
   */
  public static siteOf(url: string): string | null;

  /**
   * Adds a host to the end of a setting's text, which otherwise stays as it is.
   *
   * @param text The setting's text.
   * @param host The host.
   * @returns The text with the host, or the same text when it names the host already.
   *
   * @example
   * ```ts
   * import { SiteList } from "@noldova/browser.protocol";
   *
   * const text: string = SiteList.append("example.com", "example.net");
   * ```
   */
  public static append(text: string, host: string): string;

  /**
   * Takes every entry that covers a page's host out of a setting's text.
   *
   * @param text The setting's text.
   * @param url The page's address.
   * @returns The text without those entries; the others stay as they are written.
   *
   * @example
   * ```ts
   * import { SiteList } from "@noldova/browser.protocol";
   *
   * const text: string = SiteList.remove("example.com, example.net", "https://www.example.net/");
   * ```
   */
  public static remove(text: string, url: string): string;

  /**
   * Says whether the list names a page's host or a domain above it.
   *
   * @param url The page's address.
   * @returns Whether it does.
   *
   * @example
   * ```ts
   * import { SiteList } from "@noldova/browser.protocol";
   *
   * const isNamed: boolean = SiteList.read("example.com, docs.example.net").matches("https://www.example.com/");
   * ```
   */
  public matches(url: string): boolean;
}

/**
 * The sites cross-site tracking isn't stopped on, as Noldova Desktop takes them: names of small letters, digits, hyphens and dots, at most 1,000.
 * It compares them with a page's host as that is written, so a host that ends in a dot, such as `example.com.`, is none of them.
 */
export declare class TrackingSites {
  /**
   * Reads the setting's text.
   *
   * @param text The text.
   * @returns The hosts Noldova Desktop takes, in order and each once.
   *
   * @example
   * ```ts
   * import { TrackingSites } from "@noldova/browser.protocol";
   *
   * const hosts: readonly string[] = TrackingSites.read("example.com, docs.example.net");
   * ```
   */
  public static read(text: string): readonly string[];

  /**
   * Names the hosts of the setting's text that Noldova Desktop doesn't take.
   *
   * @param text The text.
   * @returns The hosts, such as one with an underscore or one past the first 1,000.
   *
   * @example
   * ```ts
   * import { TrackingSites } from "@noldova/browser.protocol";
   *
   * const refused: readonly string[] = TrackingSites.refusedIn("example.com, log_in.example.net");
   * ```
   */
  public static refusedIn(text: string): readonly string[];

  /**
   * Says whether a page's site can be one of them.
   *
   * @param url The page's address.
   * @returns Whether it can.
   *
   * @example
   * ```ts
   * import { TrackingSites } from "@noldova/browser.protocol";
   *
   * const canHold: boolean = TrackingSites.canHold("https://www.example.com/a");
   * ```
   */
  public static canHold(url: string): boolean;

  /**
   * Says whether a page's host is one of the hosts or under one.
   *
   * @param url The page's address.
   * @param hosts The hosts.
   * @returns Whether it is.
   *
   * @example
   * ```ts
   * import { TrackingSites } from "@noldova/browser.protocol";
   *
   * const isNamed: boolean = TrackingSites.matches("https://www.example.com/", ["example.com"]);
   * ```
   */
  public static matches(url: string, hosts: readonly string[]): boolean;
}

/**
 * The search engines the setting Search engine, `browser.searchEngine`, offers.
 *
 * @example
 * ```ts
 * import { SearchEngine } from "@noldova/browser.protocol";
 *
 * const engine: SearchEngine = SearchEngine.DuckDuckGo;
 * ```
 */
export declare const SearchEngine: {
  /** DuckDuckGo, the engine at first. */
  readonly DuckDuckGo: "DuckDuckGo";

  /** Bing. */
  readonly Bing: "Bing";

  /** Google. */
  readonly Google: "Google";

  /** Brave Search. */
  readonly Brave: "Brave";
};

/** One of the values of {@link SearchEngine}. */
export type SearchEngine = (typeof SearchEngine)[keyof typeof SearchEngine];

/**
 * The rules for the typed text that may go to a search engine for its suggestions, which both parts read alike.
 * They can't tell the beginning of an address or a password from a word.
 */
export declare class SuggestibleText {
  /**
   * Gives the text to send, without the spaces around it.
   *
   * @param text The text the person typed.
   * @param localOrigins The origins of the sites on this computer or network that Settings names.
   * @returns The text, or `null` when none of it may go: it has fewer than 2 or more than 120 characters, no letter, a sign other than a space, an apostrophe,
   * a hyphen, a comma or `&`, a word of 8 or more letters and digits that has both, or it begins `localhost`, `http`, `https`, `www` or a local site's host.
   *
   * @example
   * ```ts
   * import { SuggestibleText } from "@noldova/browser.protocol";
   *
   * const words: string | null = SuggestibleText.read(" rust borrow ", []);
   * const none: string | null = SuggestibleText.read("user@example.com", []);
   * ```
   */
  public static read(text: string, localOrigins: readonly string[]): string | null;
}

/**
 * The text the person typed in the address field, for the search engine's suggestions.
 */
export declare class SuggestionRequest {
  /**
   * The typed text alone, never the part the field completed.
   */
  public readonly text: string;

  /**
   * Creates the message.
   *
   * @param text The typed text alone, never the part the field completed.
   *
   * @example
   * ```ts
   * import { SuggestionRequest } from "@noldova/browser.protocol";
   *
   * const message: SuggestionRequest = new SuggestionRequest("rust borrow");
   * ```
   */
  public constructor(text: string);

  /**
   * Reads the message from its wire form, `{ text }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `text` is missing or isn't a string, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { SuggestionRequest } from "@noldova/browser.protocol";
   *
   * const message: SuggestionRequest = SuggestionRequest.fromJson({ text: "rust borrow" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SuggestionRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SuggestionRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SuggestionRequest("rust borrow").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The phrases the search engine suggests, none when nothing was asked or the engine gave no answer.
 */
export declare class SuggestedPhrases {
  /**
   * The phrases, the best first, as plain text.
   */
  public readonly phrases: readonly string[];

  /**
   * Creates the message.
   *
   * @param phrases The phrases, the best first, as plain text.
   *
   * @example
   * ```ts
   * import { SuggestedPhrases } from "@noldova/browser.protocol";
   *
   * const message: SuggestedPhrases = new SuggestedPhrases(["rust borrow checker"]);
   * ```
   */
  public constructor(phrases: readonly string[]);

  /**
   * Reads the message from its wire form, `{ phrases }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `phrases` is missing or isn't an array of strings, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { SuggestedPhrases } from "@noldova/browser.protocol";
   *
   * const message: SuggestedPhrases = SuggestedPhrases.fromJson({ phrases: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SuggestedPhrases;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SuggestedPhrases } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SuggestedPhrases(["rust borrow checker"]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A search the person started in a page's address field.
 */
export declare class SearchRequest {
  /**
   * The text to search for.
   */
  public readonly text: string;

  /**
   * The instance of the page document whose field it was entered in.
   */
  public readonly instance: string;

  /**
   * Creates the message.
   *
   * @param text The text to search for.
   * @param instance The instance of the page document whose field it was entered in.
   *
   * @example
   * ```ts
   * import { SearchRequest } from "@noldova/browser.protocol";
   *
   * const message: SearchRequest = new SearchRequest("rust borrow checker", "0f8fad5b-d9cb-469f-a165-70867728950e");
   * ```
   */
  public constructor(text: string, instance: string);

  /**
   * Reads the message from its wire form, `{ text, instance }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `text` or `instance` is missing or isn't a string, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { SearchRequest } from "@noldova/browser.protocol";
   *
   * const message: SearchRequest = SearchRequest.fromJson({ text: "rust", instance: "0f8fad5b-d9cb-469f-a165-70867728950e" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SearchRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SearchRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SearchRequest("rust borrow checker", "0f8fad5b-d9cb-469f-a165-70867728950e").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The answer to a window that starts without the person's own tabs from last time.
 */
export declare class PutAwayPages {
  /**
   * The instances the runtime part put away, whose tabs the window closes; every other tab stays.
   */
  public readonly instances: readonly string[];

  /**
   * Whether the window that asked hadn't reported its pages, taken one up or asked for this since the runtime part started, so this is that window's start
   * and not one that loaded again, or that the person opened again while the app runs.
   */
  public readonly isStart: boolean;

  /**
   * Creates the answer.
   *
   * @param instances The instances whose tabs the window closes; the answer keeps the array it is given.
   * @param isStart Whether this is the window's start.
   *
   * @example
   * ```ts
   * import { PutAwayPages } from "@noldova/browser.protocol";
   *
   * const pages: PutAwayPages = new PutAwayPages(["0f8fad5b-d9cb-469f-a165-70867728950e"], true);
   * ```
   */
  public constructor(instances: readonly string[], isStart: boolean);

  /**
   * Reads the answer from its wire form, `{ instances, isStart }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The answer.
   * @throws JsonException synchronously when the value isn't an object, `instances` is missing or isn't an array of strings, `isStart` is
   * missing or isn't a boolean, or it holds another field, with the path of the field or the item, such as `$.instances.0`.
   *
   * @example
   * ```ts
   * import { PutAwayPages } from "@noldova/browser.protocol";
   *
   * const pages: PutAwayPages = PutAwayPages.fromJson({ instances: [], isStart: true });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PutAwayPages;

  /**
   * Writes the answer in its wire form.
   *
   * @returns A new JSON object with `instances` and `isStart`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PutAwayPages } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PutAwayPages([], true).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Where a search opens.
 */
export declare class SearchOpening {
  /**
   * The search engine's address for the search, or `null` when it is over the length limit.
   */
  public readonly url: string | null;

  /**
   * Whether the search opens in a new tab of the person's own, since the page it was entered in isn't one, or an agent acts in it.
   */
  public readonly opensTab: boolean;

  /**
   * Creates the message.
   *
   * @param url The search engine's address for the search, or `null` when it is over the length limit.
   * @param opensTab Whether the search opens in a new tab of the person's own, since the page it was entered in isn't one, or an agent acts in it.
   *
   * @example
   * ```ts
   * import { SearchOpening } from "@noldova/browser.protocol";
   *
   * const message: SearchOpening = new SearchOpening("https://duckduckgo.com/?q=rust", false);
   * ```
   */
  public constructor(url: string | null, opensTab: boolean);

  /**
   * Reads the message from its wire form, `{ url?, opensTab }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `opensTab` is missing or isn't a boolean, `url` isn't a string, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { SearchOpening } from "@noldova/browser.protocol";
   *
   * const message: SearchOpening = SearchOpening.fromJson({ opensTab: false });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SearchOpening;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SearchOpening } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SearchOpening("https://duckduckgo.com/?q=rust", false).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The sites the person zoomed in one workspace. Only the window parts read them; no agent tool does.
 */
export declare class SiteZooms {
  /**
   * Each site's zoom as a factor, 1 for 100%, by its host name without a port. Null while no zoom can be read or kept, as when the history's
   * file can't be opened or written, so each page keeps its own.
   */
  public readonly hosts: ReadonlyMap<string, number> | null;

  /**
   * Creates the message.
   *
   * @param hosts Each site's zoom as a factor, 1 for 100%, by its host name without a port, or null while no zoom can be read or kept.
   *
   * @example
   * ```ts
   * import { SiteZooms } from "@noldova/browser.protocol";
   *
   * const message: SiteZooms = new SiteZooms(new Map([["docs.example.com", 1.25]]));
   * ```
   */
  public constructor(hosts: ReadonlyMap<string, number> | null);

  /**
   * Reads the message from its wire form, `{ hosts }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `hosts` is missing or is neither null nor an object of numbers, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { SiteZooms } from "@noldova/browser.protocol";
   *
   * const message: SiteZooms = SiteZooms.fromJson({ hosts: { "docs.example.com": 1.25 } });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SiteZooms;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SiteZooms } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SiteZooms(new Map([["docs.example.com", 1.25]])).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Asks for the sites the person zoomed in one workspace.
 */
export declare class SiteZoomsRequest {
  /**
   * The key of the workspace's profile.
   */
  public readonly profileKey: string;

  /**
   * Creates the message.
   *
   * @param profileKey The key of the workspace's profile.
   * @example
   * ```ts
   * import { SiteZoomsRequest } from "@noldova/browser.protocol";
   *
   * const message: SiteZoomsRequest = new SiteZoomsRequest("workspace-1");
   * ```
   */
  public constructor(profileKey: string);

  /**
   * Reads the message from its wire form.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path that errors name; `$` by default.
   * @returns The message.
   * @throws JsonException When the value isn't the message, or has an unknown field.
   * @example
   * ```ts
   * import { SiteZoomsRequest } from "@noldova/browser.protocol";
   *
   * const message: SiteZoomsRequest = SiteZoomsRequest.fromJson({ profileKey: "workspace-1" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SiteZoomsRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with `profileKey`.
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SiteZoomsRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SiteZoomsRequest("workspace-1").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The person put a site on one of the lists of sites in the settings, or took it off.
 */
export declare class SiteListingRequest {
  /**
   * The list's setting, `browser.popupSites`, `browser.unblockedSites` or `browser.trackingSites`.
   */
  public readonly setting: string;

  /**
   * The site's host name, without a port.
   */
  public readonly host: string;

  /**
   * Whether the list has the site from now on. When it doesn't, each entry that covers the host goes.
   */
  public readonly isListed: boolean;

  /**
   * Creates the message.
   *
   * @param setting The list's setting.
   * @param host The site's host name, without a port.
   * @param isListed Whether the list has the site from now on.
   *
   * @example
   * ```ts
   * import { SiteListingRequest } from "@noldova/browser.protocol";
   *
   * const message: SiteListingRequest = new SiteListingRequest("browser.popupSites", "docs.example.com", true);
   * ```
   */
  public constructor(setting: string, host: string, isListed: boolean);

  /**
   * Reads the message from its wire form, `{ setting, host, isListed }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, a field is missing or has another type, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { SiteListingRequest } from "@noldova/browser.protocol";
   *
   * const message: SiteListingRequest = SiteListingRequest.fromJson({ setting: "browser.popupSites", host: "docs.example.com", isListed: true });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SiteListingRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with `setting`, `host` and `isListed`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SiteListingRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SiteListingRequest("browser.popupSites", "docs.example.com", true).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The person zoomed the site that a tab shows, or reset its zoom.
 */
export declare class ZoomRequest {
  /**
   * The tab's page instance.
   */
  public readonly instance: string;

  /**
   * The site's host name, without a port.
   */
  public readonly host: string;

  /**
   * The zoom as a factor, 1 for 100%, or null once the person reset it.
   */
  public readonly zoom: number | null;

  /**
   * Creates the message.
   *
   * @param instance The tab's page instance.
   * @param host The site's host name, without a port.
   * @param zoom The zoom as a factor, 1 for 100%, or null once the person reset it.
   *
   * @example
   * ```ts
   * import { ZoomRequest } from "@noldova/browser.protocol";
   *
   * const message: ZoomRequest = new ZoomRequest("page-1", "docs.example.com", 1.25);
   * ```
   */
  public constructor(instance: string, host: string, zoom: number | null);

  /**
   * Reads the message from its wire form, `{ instance, host, zoom? }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `instance` or `host` is missing or isn't a string, `zoom` isn't a number, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { ZoomRequest } from "@noldova/browser.protocol";
   *
   * const message: ZoomRequest = ZoomRequest.fromJson({ instance: "page-1", host: "docs.example.com" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): ZoomRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { ZoomRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new ZoomRequest("page-1", "docs.example.com", 1.25).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The sites of the person's own browsing they typed the address of or pressed a link to, which the address field completes, the one they went to most and lately first.
 * In an app that is a browser and has no agents, the sites its history counts as the person's own.
 * A site is left out when it has a port of its own or isn't reached over `https:`.
 */
export declare class TypedSites {
  /**
   * Each site's host, in the order the address field tries them.
   */
  public readonly hosts: readonly string[];

  /**
   * Creates the message.
   *
   * @param hosts Each site's host, in the order the address field tries them.
   *
   * @example
   * ```ts
   * import { TypedSites } from "@noldova/browser.protocol";
   *
   * const message: TypedSites = new TypedSites(["example.com"]);
   * ```
   */
  public constructor(hosts: readonly string[]);

  /**
   * Reads the message from its wire form, `{ hosts }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when the value isn't an object, `hosts` is missing or isn't an array of strings, or it holds another field, with the path of the field.
   *
   * @example
   * ```ts
   * import { TypedSites } from "@noldova/browser.protocol";
   *
   * const message: TypedSites = TypedSites.fromJson({ hosts: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): TypedSites;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object with its fields.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { TypedSites } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new TypedSites(["example.com"]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A page the person keeps, or a folder of them.
 */
export declare class Bookmark {
  /**
   * The bookmark's number, which no other one ever gets.
   */
  public readonly id: number;

  /**
   * The number of the folder it's in, or null at the top.
   */
  public readonly folder: number | null;

  /**
   * The name the person sees.
   */
  public readonly name: string;

  /**
   * The page's address, or null for a folder.
   */
  public readonly url: string | null;

  /**
   * Whether it is marked as a favorite; false for a folder.
   */
  public readonly isFavorite: boolean;

  /**
   * Creates the message.
   *
   * @param id The bookmark's number, which no other one ever gets.
   * @param folder The number of the folder it's in, or null at the top.
   * @param name The name the person sees.
   * @param url The page's address, or null for a folder.
   * @param isFavorite Whether it is marked as a favorite; pass `false` for a folder.
   *
   * @example
   * ```ts
   * import { Bookmark } from "@noldova/browser.protocol";
   *
   * const message: Bookmark = new Bookmark(7, null, "Example", "https://example.com/a", false);
   * ```
   */
  public constructor(id: number, folder: number | null, name: string, url: string | null, isFavorite: boolean);

  /**
   * Whether it's a folder, so without an address.
   */
  public get isFolder(): boolean;

  /**
   * Reads the message from its wire form, `{ id, folder, name, url, isFavorite }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { Bookmark } from "@noldova/browser.protocol";
   *
   * const message: Bookmark = Bookmark.fromJson({ id: 7, folder: null, name: "Example", url: "https://example.com/a", isFavorite: false });
   * ```
   */
  public static fromJson(value: unknown, path?: string): Bookmark;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { Bookmark } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new Bookmark(7, null, "Example", "https://example.com/a", false).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names the pages the kept groups of tabs still have once the person cleared any of the history. It carries no name, title or address.
 */
export declare class KeptGroupPages {
  /**
   * The instances the pages had before their group closed.
   */
  public readonly instances: readonly string[];

  /**
   * Creates the pages.
   *
   * @param instances The instances; the pages keep the array they are given.
   *
   * @example
   * ```ts
   * import { KeptGroupPages } from "@noldova/browser.protocol";
   *
   * const pages: KeptGroupPages = new KeptGroupPages(["0f8fad5b-d9cb-469f-a165-70867728950e"]);
   * ```
   */
  public constructor(instances: readonly string[]);

  /**
   * Reads the pages from their wire form, `{ instances }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The pages.
   * @throws JsonException synchronously when the value isn't an object, `instances` is missing or isn't an array of strings, or it holds
   * another field, with the path of the field or the item.
   *
   * @example
   * ```ts
   * import { KeptGroupPages } from "@noldova/browser.protocol";
   *
   * const pages: KeptGroupPages = KeptGroupPages.fromJson({ instances: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): KeptGroupPages;

  /**
   * Writes the pages in their wire form.
   *
   * @returns A new JSON object with `instances`.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { KeptGroupPages } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new KeptGroupPages([]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * A group of tabs the person closed and can open again.
 */
export declare class KeptTabGroup {
  /**
   * What names it.
   */
  public readonly id: string;

  /**
   * Its name.
   */
  public readonly name: string;

  /**
   * Its color.
   */
  public readonly color: string;

  /**
   * Its pages in their order.
   */
  public readonly pages: readonly ClosedPage[];

  /**
   * When it was closed, in milliseconds since 1970.
   */
  public readonly keptAt: number;

  /**
   * Creates the message.
   */
  public constructor(id: string, name: string, color: string, pages: readonly ClosedPage[], keptAt: number);

  /**
   * Reads the message from its wire form.
   */
  public static fromJson(value: unknown, path?: string): KeptTabGroup;

  /**
   * Writes the message in its wire form.
   */
  public toJson(): JsonObject;
}

/**
 * The kept groups, the one closed last first, and which deleted ones can still come back.
 */
export declare class KeptTabGroupListing {
  /**
   * The groups.
   */
  public readonly groups: readonly KeptTabGroup[];

  /**
   * The ids of the deleted groups that can still come back.
   */
  public readonly restorable: readonly string[];

  /**
   * Creates the message, by default with no deleted group that can come back.
   */
  public constructor(groups: readonly KeptTabGroup[], restorable?: readonly string[]);

  /**
   * Reads the message from its wire form.
   */
  public static fromJson(value: unknown, path?: string): KeptTabGroupListing;

  /**
   * Writes the message in its wire form.
   */
  public toJson(): JsonObject;
}

/**
 * Keeps a group whose tabs are about to close.
 */
export declare class KeepTabGroupRequest {
  /**
   * Its name.
   */
  public readonly name: string;

  /**
   * Its color.
   */
  public readonly color: string;

  /**
   * The instances of its tabs in their order.
   */
  public readonly instances: readonly string[];

  /**
   * Creates the message.
   */
  public constructor(name: string, color: string, instances: readonly string[]);

  /**
   * Reads the message from its wire form.
   */
  public static fromJson(value: unknown, path?: string): KeepTabGroupRequest;

  /**
   * Writes the message in its wire form.
   */
  public toJson(): JsonObject;
}

/**
 * A tab of their own that the person closed and can open again.
 */
export declare class ClosedPage {
  /**
   * The instance that names the closed tab in the list. In the answer to {@link BrowserMethods.reopenClosedPage} it's the new instance the tab opens under.
   */
  public readonly instance: string;

  /**
   * The page's address.
   */
  public readonly url: string;

  /**
   * The page's title, or an empty text without one.
   */
  public readonly title: string;

  /**
   * The page's icon as a data address, or null without one.
   */
  public readonly image: string | null;

  /**
   * Whether a page led the tab to its address on this computer or its network, not the person, so the tab comes back to it as a page's choice.
   */
  public readonly isLed: boolean;

  /**
   * Creates the message.
   *
   * @param instance The instance that names the closed tab in the list, or the new one it opens under.
   * @param url The page's address.
   * @param title The page's title, or an empty text without one.
   * @param image The page's icon as a data address, or null without one.
   * @param isLed Whether a page led the tab to its address on this computer or its network; false by default.
   *
   * @example
   * ```ts
   * import { ClosedPage } from "@noldova/browser.protocol";
   *
   * const message: ClosedPage = new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null);
   * ```
   */
  public constructor(instance: string, url: string, title: string, image: string | null, isLed?: boolean);

  /**
   * Reads the message from its wire form, `{ instance, url, title, image, isLed? }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { ClosedPage } from "@noldova/browser.protocol";
   *
   * const message: ClosedPage = ClosedPage.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null });
   * ```
   */
  public static fromJson(value: unknown, path?: string): ClosedPage;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { ClosedPage } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The tabs of their own that the person closed, the last one first.
 */
export declare class ClosedPageListing {
  /**
   * The closed tabs, the last one first.
   */
  public readonly pages: readonly ClosedPage[];

  /**
   * Creates the message.
   *
   * @param pages The closed tabs, the last one first.
   *
   * @example
   * ```ts
   * import { ClosedPage, ClosedPageListing } from "@noldova/browser.protocol";
   *
   * const message: ClosedPageListing = new ClosedPageListing([new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null)]);
   * ```
   */
  public constructor(pages: readonly ClosedPage[]);

  /**
   * Reads the message from its wire form, `{ pages }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { ClosedPageListing } from "@noldova/browser.protocol";
   *
   * const message: ClosedPageListing = ClosedPageListing.fromJson({ pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): ClosedPageListing;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { ClosedPage, ClosedPageListing } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new ClosedPageListing([new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null)]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names a closed tab, to open it again or to keep it for the app's next start.
 */
export declare class ClosedPageRequest {
  /**
   * The tab's document instance, or null for the one closed last; to keep one for the next start, null for none.
   */
  public readonly instance: string | null;

  /**
   * Creates the message.
   *
   * @param instance The tab's document instance, or null for the one closed last.
   *
   * @example
   * ```ts
   * import { ClosedPageRequest } from "@noldova/browser.protocol";
   *
   * const message: ClosedPageRequest = new ClosedPageRequest(null);
   * ```
   */
  public constructor(instance: string | null);

  /**
   * Reads the message from its wire form, `{ instance }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { ClosedPageRequest } from "@noldova/browser.protocol";
   *
   * const message: ClosedPageRequest = ClosedPageRequest.fromJson({ instance: null });
   * ```
   */
  public static fromJson(value: unknown, path?: string): ClosedPageRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { ClosedPageRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new ClosedPageRequest(null).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Says that a page is gone for good.
 */
export declare class PageClosingRequest {
  /**
   * The page's document instance.
   */
  public readonly instance: string;

  /**
   * The page's title when the person closed the tab, which can then open again; left out otherwise.
   */
  public readonly title?: string;

  /**
   * Creates the message.
   *
   * @param instance The page's document instance.
   * @param title The page's title when the person closed the tab, which can then open again; left out otherwise.
   *
   * @example
   * ```ts
   * import { PageClosingRequest } from "@noldova/browser.protocol";
   *
   * const message: PageClosingRequest = new PageClosingRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "Example");
   * ```
   */
  public constructor(instance: string, title?: string);

  /**
   * Reads the message from its wire form, `{ instance, title? }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { PageClosingRequest } from "@noldova/browser.protocol";
   *
   * const message: PageClosingRequest = PageClosingRequest.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", title: "Example" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): PageClosingRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { PageClosingRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new PageClosingRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "Example").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names a bookmark to remove, with what lies in it as the person saw it.
 */
export declare class BookmarkRequest {
  /**
   * The bookmark's number.
   */
  public readonly id: number;

  /**
   * The numbers of all that lay in the folder, in its folders too, as the person saw it, in any order; none for a page or when the request doesn't tell. A folder that holds others by then stays.
   */
  public readonly inside: readonly number[];

  /**
   * Creates the message.
   *
   * @param id The bookmark's number.
   * @param inside The numbers of all that lay in the folder, in its folders too, as the person saw it; none by default, which removes a page or an empty folder.
   *
   * @example
   * ```ts
   * import { BookmarkRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkRequest = new BookmarkRequest(7, []);
   * ```
   */
  public constructor(id: number, inside?: readonly number[]);

  /**
   * Reads the message from its wire form, `{ id, inside }`, where `inside` can be missing.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BookmarkRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkRequest = BookmarkRequest.fromJson({ id: 7, inside: [] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BookmarkRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BookmarkRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BookmarkRequest(7, []).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Asks to keep a page as a bookmark.
 */
export declare class BookmarkPageRequest {
  /**
   * The page's address.
   */
  public readonly url: string;

  /**
   * The name the person sees.
   */
  public readonly name: string;

  /**
   * The icon of the page's site as a data address, or null without one.
   */
  public readonly image: string | null;

  /**
   * Creates the message.
   *
   * @param url The page's address.
   * @param name The name the person sees.
   * @param image The icon of the page's site as a data address, or null without one; anything but a small PNG picture counts as none.
   *
   * @example
   * ```ts
   * import { BookmarkPageRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkPageRequest = new BookmarkPageRequest("https://example.com/a", "Example", null);
   * ```
   */
  public constructor(url: string, name: string, image: string | null);

  /**
   * Reads the message from its wire form, `{ url, name, image }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BookmarkPageRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkPageRequest = BookmarkPageRequest.fromJson({ url: "https://example.com/a", name: "Example", image: null });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BookmarkPageRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BookmarkPageRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BookmarkPageRequest("https://example.com/a", "Example", null).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Asks for a new folder among the bookmarks.
 */
export declare class BookmarkFolderRequest {
  /**
   * The number of the folder it goes into, or null at the top.
   */
  public readonly folder: number | null;

  /**
   * The name the person sees.
   */
  public readonly name: string;

  /**
   * Creates the message.
   *
   * @param folder The number of the folder it goes into, or null at the top.
   * @param name The name the person sees.
   *
   * @example
   * ```ts
   * import { BookmarkFolderRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkFolderRequest = new BookmarkFolderRequest(null, "News");
   * ```
   */
  public constructor(folder: number | null, name: string);

  /**
   * Reads the message from its wire form, `{ folder, name }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BookmarkFolderRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkFolderRequest = BookmarkFolderRequest.fromJson({ folder: null, name: "News" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BookmarkFolderRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BookmarkFolderRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BookmarkFolderRequest(null, "News").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Gives a bookmark another name, address or folder, all of it or nothing. A value that is the same as in the known bookmark was left alone, and keeps what the bookmark has by then.
 */
export declare class BookmarkEditRequest {
  /**
   * The bookmark's number.
   */
  public readonly id: number;

  /**
   * The name the person sees.
   */
  public readonly name: string;

  /**
   * The page's address, or null for a folder.
   */
  public readonly url: string | null;

  /**
   * The folder it lies in from then on, at the end when it is another one, or null for the top.
   */
  public readonly folder: number | null;

  /**
   * Whether it is marked as a favorite from then on; false for a folder.
   */
  public readonly isFavorite: boolean;

  /**
   * The bookmark as the person saw it when they began, or null when the request doesn't tell. Then the bookmark gets every value, also over another window's change.
   */
  public readonly known: Bookmark | null;

  /**
   * Creates the message.
   *
   * @param id The bookmark's number.
   * @param name The name the person sees.
   * @param url The page's address, or null for a folder.
   * @param folder The folder it lies in from then on, or null for the top.
   * @param isFavorite Whether it is marked as a favorite from then on; pass `false` for a folder.
   * @param known The bookmark as the person saw it when they began; null by default.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkEditRequest } from "@noldova/browser.protocol";
   *
   * const known: Bookmark = new Bookmark(7, null, "Garden", "https://example.com/a", false);
   * const message: BookmarkEditRequest = new BookmarkEditRequest(7, "Example", "https://example.com/a", null, false, known);
   * ```
   */
  public constructor(id: number, name: string, url: string | null, folder: number | null, isFavorite: boolean, known?: Bookmark | null);

  /**
   * Reads the message from its wire form, `{ id, name, url, folder, isFavorite, known }`, where `known` can be missing.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BookmarkEditRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkEditRequest = BookmarkEditRequest.fromJson({
   *   id: 7, name: "Example", url: "https://example.com/a", folder: null, isFavorite: false,
   *   known: { id: 7, folder: null, name: "Garden", url: "https://example.com/a", isFavorite: false }
   * });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BookmarkEditRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { Bookmark, BookmarkEditRequest } from "@noldova/browser.protocol";
   *
   * const known: Bookmark = new Bookmark(7, null, "Garden", "https://example.com/a", false);
   * const json: JsonObject = new BookmarkEditRequest(7, "Example", "https://example.com/a", null, false, known).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Moves a bookmark to a place in a folder.
 */
export declare class BookmarkMoveRequest {
  /**
   * The bookmark's number.
   */
  public readonly id: number;

  /**
   * The number of the folder it goes into, or null at the top.
   */
  public readonly folder: number | null;

  /**
   * How many of the folder's other bookmarks stand before it.
   */
  public readonly place: number;

  /**
   * Creates the message.
   *
   * @param id The bookmark's number.
   * @param folder The number of the folder it goes into, or null at the top.
   * @param place How many of the folder's other bookmarks stand before it.
   *
   * @example
   * ```ts
   * import { BookmarkMoveRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkMoveRequest = new BookmarkMoveRequest(7, null, 0);
   * ```
   */
  public constructor(id: number, folder: number | null, place: number);

  /**
   * Reads the message from its wire form, `{ id, folder, place }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BookmarkMoveRequest } from "@noldova/browser.protocol";
   *
   * const message: BookmarkMoveRequest = BookmarkMoveRequest.fromJson({ id: 7, folder: null, place: 0 });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BookmarkMoveRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BookmarkMoveRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BookmarkMoveRequest(7, null, 0).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The bookmarks, each folder's in their order, and the icons of their sites.
 */
export declare class BookmarkListing {
  /**
   * The bookmarks, folders among them.
   */
  public readonly bookmarks: readonly Bookmark[];

  /**
   * The icons of the pages' sites, one for each site that has one.
   */
  public readonly icons: readonly SiteIcon[];

  /**
   * Creates the message.
   *
   * @param bookmarks The bookmarks, folders among them.
   * @param icons The icons of the pages' sites, one for each site that has one.
   *
   * @example
   * ```ts
   * import { BookmarkListing, Bookmark, SiteIcon } from "@noldova/browser.protocol";
   *
   * const message: BookmarkListing = new BookmarkListing([new Bookmark(7, null, "Example", "https://example.com/a", false)], [new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=")]);
   * ```
   */
  public constructor(bookmarks: readonly Bookmark[], icons: readonly SiteIcon[]);

  /**
   * Reads the message from its wire form, `{ bookmarks, icons }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { BookmarkListing } from "@noldova/browser.protocol";
   *
   * const message: BookmarkListing = BookmarkListing.fromJson({ bookmarks: [{ id: 7, folder: null, name: "Example", url: "https://example.com/a", isFavorite: false }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }] });
   * ```
   */
  public static fromJson(value: unknown, path?: string): BookmarkListing;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { BookmarkListing, Bookmark, SiteIcon } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new BookmarkListing([new Bookmark(7, null, "Example", "https://example.com/a", false)], [new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=")]).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The bookmarks as they lie in their folders, each folder's in their order. The runtime part and the windows use the same rules for what can lie where.
 */
export declare class BookmarkTree {
  /**
   * The bookmarks, folders among them.
   */
  public readonly bookmarks: readonly Bookmark[];

  /**
   * Creates the tree.
   *
   * @param bookmarks The bookmarks, each folder's in their order.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * ```
   */
  public constructor(bookmarks: readonly Bookmark[]);

  /**
   * Whether there is no room for another bookmark.
   */
  public get isFull(): boolean;

  /**
   * Finds a bookmark by its number.
   *
   * @param id The bookmark's number.
   * @returns The bookmark, or null when it isn't there.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * const folder: Bookmark | null = tree.find(7);
   * ```
   */
  public find(id: number): Bookmark | null;

  /**
   * Finds the bookmark of a page.
   *
   * @param url The page's address.
   * @returns The bookmark, or null when the page has none.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * const page: Bookmark | null = tree.findPage("https://example.com/a");
   * ```
   */
  public findPage(url: string): Bookmark | null;

  /**
   * Lists what lies in a folder itself.
   *
   * @param folder The folder's number, or null for the top.
   * @returns Its bookmarks in their order.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * const pages: readonly Bookmark[] = tree.childrenOf(7);
   * ```
   */
  public childrenOf(folder: number | null): readonly Bookmark[];

  /**
   * Lists a bookmark and all that lies in it.
   *
   * @param bookmark The bookmark.
   * @returns The bookmark itself first.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * const all: readonly Bookmark[] = tree.branchOf(new Bookmark(7, null, "News", null, false));
   * ```
   */
  public branchOf(bookmark: Bookmark): readonly Bookmark[];

  /**
   * Tells whether these and no others lie in a bookmark, in its folders too.
   *
   * @param bookmark The bookmark.
   * @param inside The numbers of the ones that should lie in it, in any order, without its own; none for a page.
   * @returns Whether they do.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const news: Bookmark = new Bookmark(7, null, "News", null, false);
   * const isSame: boolean = new BookmarkTree([news, new Bookmark(8, 7, "Example", "https://example.com/a", false)]).holdsOnly(news, [8]);
   * ```
   */
  public holdsOnly(bookmark: Bookmark, inside: readonly number[]): boolean;

  /**
   * Lists a folder and those it lies in, the outermost first.
   *
   * @param folder The folder's number, or null for the top.
   * @returns The folders, none for the top, or null when it isn't a folder that is there.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * const path: readonly Bookmark[] | null = tree.pathOf(7);
   * ```
   */
  public pathOf(folder: number | null): readonly Bookmark[] | null;

  /**
   * Says whether a bookmark can lie in a folder: the folder is there and doesn't lie in the bookmark itself, and no folder gets too deep.
   *
   * @param folder The folder's number, or null for the top.
   * @param bookmark The bookmark, or null for a new one.
   * @param isFolder Whether a new one is a folder.
   * @returns Whether it can.
   *
   * @example
   * ```ts
   * import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
   *
   * const tree: BookmarkTree = new BookmarkTree([new Bookmark(7, null, "News", null, false), new Bookmark(8, 7, "Example", "https://example.com/a", false)]);
   * const canHold: boolean = tree.canHold(7, null, true);
   * ```
   */
  public canHold(folder: number | null, bookmark: Bookmark | null, isFolder: boolean): boolean;
}

/**
 * A page the person visited in a tab of their own, as the history keeps it: one for each address and day.
 */
export declare class HistoryVisit {
  /**
   * The entry's number, which no other entry ever gets.
   */
  public readonly id: number;

  /**
   * The page's address, without a user name, a password or the part after `#`, unless the site uses that part as its path.
   */
  public readonly url: string;

  /**
   * The page's title, or an empty text when it had none.
   */
  public readonly title: string;

  /**
   * When the person was there last on that day, in milliseconds since 1970.
   */
  public readonly visitedAt: number;

  /**
   * Creates the message.
   *
   * @param id The entry's number, which no other entry ever gets.
   * @param url The page's address, without a user name, a password or the part after `#`, unless the site uses that part as its path.
   * @param title The page's title, or an empty text when it had none.
   * @param visitedAt When the person was there last on that day, in milliseconds since 1970.
   *
   * @example
   * ```ts
   * import { HistoryVisit } from "@noldova/browser.protocol";
   *
   * const message: HistoryVisit = new HistoryVisit(7, "https://example.com/a", "Example", 1_700_000_000_000);
   * ```
   */
  public constructor(id: number, url: string, title: string, visitedAt: number);

  /**
   * Reads the message from its wire form, `{ id, url, title, visitedAt }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { HistoryVisit } from "@noldova/browser.protocol";
   *
   * const message: HistoryVisit = HistoryVisit.fromJson({ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 1_700_000_000_000 });
   * ```
   */
  public static fromJson(value: unknown, path?: string): HistoryVisit;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { HistoryVisit } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new HistoryVisit(7, "https://example.com/a", "Example", 1_700_000_000_000).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * The icon of a site in the history.
 */
export declare class SiteIcon {
  /**
   * The site's host, with its port when it isn't the scheme's own.
   */
  public readonly host: string;

  /**
   * The icon, as a `data:` address of a PNG picture.
   */
  public readonly image: string;

  /**
   * Creates the message.
   *
   * @param host The site's host, with its port when it isn't the scheme's own.
   * @param image The icon, as a `data:` address of a PNG picture.
   *
   * @example
   * ```ts
   * import { SiteIcon } from "@noldova/browser.protocol";
   *
   * const message: SiteIcon = new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=");
   * ```
   */
  public constructor(host: string, image: string);

  /**
   * Reads the message from its wire form, `{ host, image }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { SiteIcon } from "@noldova/browser.protocol";
   *
   * const message: SiteIcon = SiteIcon.fromJson({ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SiteIcon;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SiteIcon } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Asks for entries of the history, the latest first.
 */
export declare class HistoryRequest {
  /**
   * The words an entry has in its title or address, of which the first eight count, or an empty text for every entry.
   */
  public readonly text: string;

  /**
   * The last entry the window has, so the answer goes on after it, or null for the latest.
   */
  public readonly before: HistoryVisit | null;

  /**
   * Creates the message.
   *
   * @param text The words an entry has in its title or address, of which the first eight count, or an empty text for every entry.
   * @param before The last entry the window has, so the answer goes on after it, or null for the latest.
   *
   * @example
   * ```ts
   * import { HistoryRequest } from "@noldova/browser.protocol";
   *
   * const message: HistoryRequest = new HistoryRequest("garden", null);
   * ```
   */
  public constructor(text: string, before: HistoryVisit | null);

  /**
   * Reads the message from its wire form, `{ text, before }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { HistoryRequest } from "@noldova/browser.protocol";
   *
   * const message: HistoryRequest = HistoryRequest.fromJson({ text: "garden", before: null });
   * ```
   */
  public static fromJson(value: unknown, path?: string): HistoryRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { HistoryRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new HistoryRequest("garden", null).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Entries of the history, the latest first.
 */
export declare class HistoryListing {
  /**
   * The entries.
   */
  public readonly visits: readonly HistoryVisit[];

  /**
   * The icons of the entries' sites, one for each site that has one.
   */
  public readonly icons: readonly SiteIcon[];

  /**
   * Whether older entries fit the request too.
   */
  public readonly hasMore: boolean;

  /**
   * Creates the message.
   *
   * @param visits The entries.
   * @param icons The icons of the entries' sites, one for each site that has one.
   * @param hasMore Whether older entries fit the request too.
   *
   * @example
   * ```ts
   * import { HistoryListing, HistoryVisit, SiteIcon } from "@noldova/browser.protocol";
   *
   * const message: HistoryListing = new HistoryListing([new HistoryVisit(7, "https://example.com/a", "Example", 5)], [new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=")], true);
   * ```
   */
  public constructor(visits: readonly HistoryVisit[], icons: readonly SiteIcon[], hasMore: boolean);

  /**
   * Reads the message from its wire form, `{ visits, icons, hasMore }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { HistoryListing } from "@noldova/browser.protocol";
   *
   * const message: HistoryListing = HistoryListing.fromJson({ visits: [{ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 5 }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }], hasMore: true });
   * ```
   */
  public static fromJson(value: unknown, path?: string): HistoryListing;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { HistoryListing, HistoryVisit, SiteIcon } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new HistoryListing([new HistoryVisit(7, "https://example.com/a", "Example", 5)], [new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=")], true).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names an entry of the history.
 */
export declare class VisitRequest {
  /**
   * The entry's number.
   */
  public readonly id: number;

  /**
   * Creates the message.
   *
   * @param id The entry's number.
   *
   * @example
   * ```ts
   * import { VisitRequest } from "@noldova/browser.protocol";
   *
   * const message: VisitRequest = new VisitRequest(7);
   * ```
   */
  public constructor(id: number);

  /**
   * Reads the message from its wire form, `{ id }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { VisitRequest } from "@noldova/browser.protocol";
   *
   * const message: VisitRequest = VisitRequest.fromJson({ id: 7 });
   * ```
   */
  public static fromJson(value: unknown, path?: string): VisitRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { VisitRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new VisitRequest(7).toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * Names a site whose entries leave the history.
 */
export declare class SiteRequest {
  /**
   * The site's host, with its port when it isn't the scheme's own.
   */
  public readonly host: string;

  /**
   * Creates the message.
   *
   * @param host The site's host, with its port when it isn't the scheme's own.
   *
   * @example
   * ```ts
   * import { SiteRequest } from "@noldova/browser.protocol";
   *
   * const message: SiteRequest = new SiteRequest("example.com");
   * ```
   */
  public constructor(host: string);

  /**
   * Reads the message from its wire form, `{ host }`.
   *
   * @param value The parsed JSON value.
   * @param path The JSON path a rejection reports; `$` by default.
   * @returns The message.
   * @throws JsonException synchronously when a field is missing, wrong or unknown, with the path of the field.
   *
   * @example
   * ```ts
   * import { SiteRequest } from "@noldova/browser.protocol";
   *
   * const message: SiteRequest = SiteRequest.fromJson({ host: "example.com" });
   * ```
   */
  public static fromJson(value: unknown, path?: string): SiteRequest;

  /**
   * Writes the message in its wire form.
   *
   * @returns A new JSON object.
   *
   * @example
   * ```ts
   * import type { JsonObject } from "@noldova/context.json";
   * import { SiteRequest } from "@noldova/browser.protocol";
   *
   * const json: JsonObject = new SiteRequest("example.com").toJson();
   * ```
   */
  public toJson(): JsonObject;
}

/**
 * How well a page fits what the person types in the address field.
 */
export declare class SiteFit {
  /**
   * Ranks a page: 0 when its address starts with the text, 1 when a part of its host does, 2 when a word of its title does, and 3 when the text stands anywhere else in them.
   *
   * @param typed What the person typed.
   * @param address The page's address.
   * @param title The page's title.
   * @returns The rank, the lower the better, or null for a page that isn't on the web or doesn't fit.
   *
   * @example
   * ```ts
   * import { SiteFit } from "@noldova/browser.protocol";
   *
   * const rank: number | null = SiteFit.rankOf("exa", "https://www.example.com/", "Example");
   * ```
   */
  public static rankOf(typed: string, address: string, title: string): number | null;

  /**
   * Takes the `www.` a person leaves out off a host.
   *
   * @param host The host.
   * @returns The host without it.
   *
   * @example
   * ```ts
   * import { SiteFit } from "@noldova/browser.protocol";
   *
   * const host: string = SiteFit.withoutPrefix("www.example.com");
   * ```
   */
  public static withoutPrefix(host: string): string;
}
