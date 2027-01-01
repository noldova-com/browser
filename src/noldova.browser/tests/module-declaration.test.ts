/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";

import { ElementFactsScript, PageChangeScript } from "@noldova/browser.protocol";
import { JsonReader } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { FieldSelectScript } from "../src/models/field-select-script.ts";
import { FocusedElementScript } from "../src/models/focused-element-script.ts";
import { PageSnapshotScript } from "../src/models/page-snapshot-script.ts";
import { PageTextScript } from "../src/models/page-text-script.ts";
import { Resources } from "../src/resources.ts";

async function readDeclarationAsync(file: string): Promise<unknown> {
  const declaration: unknown = JSON.parse(await readFile(new URL(file, import.meta.url), "utf8"));
  return declaration;
}

describe("module.json", () => {
  it("declares its dependencies as an object of module ids and exact versions, with none", async () => {
    expect(await readDeclarationAsync("../module.json")).toEqual(expect.objectContaining({ dependencies: {} }));
  });

  it("declares the tools the runtime part registers, in the protocol's order", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { tools: ["browser_navigate", "browser_snapshot", "browser_click", "browser_type",
      "browser_press_key", "browser_screenshot", "browser_console", "browser_wait_for", "browser_tabs"] } });
  });

  it("declares the methods the runtime part registers, and no other", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { methods: ["browser.allowTypedAddress", "browser.passTypedRedirect",
      "browser.endTypedRedirects", "browser.readyPage", "browser.prepareBrowserLink", "browser.openFromPage", "browser.rememberPage", "browser.readPage", "browser.forgetPage", "browser.clearBrowsingData", "browser.sayNotCleared", "browser.readAppName",
      "browser.stopPage", "browser.readActivities", "browser.claimPage", "browser.holdPages", "browser.putAwayPages", "browser.letGoPage", "browser.leavePage", "browser.sharePage",
      "browser.stopSharing", "browser.readShares", "browser.readListedPages", "browser.resumePage", "browser.readTargetShares", "browser.sharePageWithTarget", "browser.stopTargetShare", "browser.readBlocking",
      "browser.readFilterLists", "browser.updateFilterLists", "browser.suggest", "browser.openSearch", "browser.readTypedSites", "browser.readHistory", "browser.suggestVisits", "browser.removeVisit", "browser.removeSiteVisits", "browser.clearHistory", "browser.settleRemovals",
      "browser.readSiteZooms", "browser.rememberZoom", "browser.listSite", "browser.readBookmarks", "browser.addBookmark", "browser.addBookmarkFolder", "browser.editBookmark", "browser.moveBookmark", "browser.removeBookmark", "browser.readClosedPages", "browser.reopenClosedPage", "browser.readTabGroups", "browser.keepTabGroup", "browser.reopenTabGroup", "browser.finishTabGroup", "browser.deleteTabGroup", "browser.restoreTabGroup", "browser.openTabGroupPage", "browser.keepLastPage", "browser.reopenLastPage"] } });
  });

  it("declares the page activity, shared tabs, ad blocker, cleared icon, history, site zoom, bookmark, closed tab and kept group events the runtime part publishes, and no other", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { events: ["browser.pageActivity", "browser.pageShares", "browser.listedPages", "browser.targetSharesChanged",
      "browser.pageBlocking", "browser.filterListsChanged", "browser.iconsCleared", "browser.historyChanged", "browser.historyRemoved", "browser.siteZoomsChanged", "browser.bookmarksChanged", "browser.closedPagesChanged", "browser.tabGroupsChanged", "browser.tabGroupsCleared"] } });
  });

  it("declares the one notification the runtime part posts, that something wasn't cleared where the window that would say so is gone", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { notifications: ["browser.siteDataNotDeleted"] } });
  });
});

describe("settings.json", () => {
  it("declares the settings that module.json lists, the links' on the Browser page's Links group with the values the window part reads and the list it checks, the agents' switch on its Agents group, on by default, the search engine and its suggestions on its Search group, and the sites on this computer or network and the sites allowed pop-ups on its Sites group, whether it asks where to save a file, off by default, on its Downloads group, and the ad blocker's switch, on by default, its sites, the switch that stops cross-site tracking, on by default, and the sites it leaves out on the group Ads and trackers, whether it saves the history, on by default, on its History group, and the button that deletes what sites saved on its Site data group", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { settings: ["browser.defaultBrowser", "browser.linkClick", "browser.linkMiddleClick", "browser.systemSites",
      "browser.agentTools", "browser.searchEngine", "browser.searchSuggestions", "browser.localSites", "browser.popupSites", "browser.askWhereToSave", "browser.blockAds", "browser.runScriptlets", "browser.unblockedSites", "browser.stopTracking", "browser.trackingSites", "browser.saveHistory", "browser.siteData", "browser.newTabPage", "browser.startTabs", "browser.startPage", "browser.lastTab", "browser.tabSleep", "browser.sleepAfter", "browser.awakeSites", "browser.pageZoom"], settingsPages: ["browser.filterLists"] } });
    expect(await readDeclarationAsync("../settings.json")).toMatchObject({ settings: [
      expect.objectContaining({ name: "browser.defaultBrowser", default: null, shownWith: "BrowserModule", page: "Browser", group: "Links",
        type: { kind: "Action", command: "browser.makeDefault", label: "Make default" } }),
      expect.objectContaining({ name: "browser.linkClick", default: "InApp", shownWith: "NoBrowserModule", page: "Browser", group: "Links",
        type: { kind: "Choice", options: [{ value: "InApp", title: "In the app's browser" }, { value: "System", title: "In your browser" }] } }),
      expect.objectContaining({ name: "browser.linkMiddleClick", default: "Modified", shownWith: "NoBrowserModule", page: "Browser", group: "Links",
        type: { kind: "Choice", options: [{ value: "Modified", title: "Like Ctrl+click" }, { value: "Plain", title: "Like a click" }] } }),
      expect.objectContaining({ name: "browser.systemSites", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", shownWith: "NoBrowserModule", page: "Browser", group: "Links" }),
      expect.objectContaining({ name: "browser.agentTools", type: { kind: "Boolean" }, default: true, shownWith: "PermissionsModule", page: "Browser", group: "Agents" }),
      expect.objectContaining({ name: "browser.searchEngine", default: "DuckDuckGo", page: "Browser", group: "Search", type: { kind: "Choice",
        options: [{ value: "DuckDuckGo", title: "DuckDuckGo" }, { value: "Bing", title: "Bing" }, { value: "Google", title: "Google" }, { value: "Brave", title: "Brave Search" }] } }),
      expect.objectContaining({ name: "browser.searchSuggestions", type: { kind: "Boolean" }, page: "Browser", group: "Search" }),
      expect.objectContaining({ name: "browser.localSites", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", page: "Browser", group: "Sites" }),
      expect.objectContaining({ name: "browser.popupSites", title: "Allow pop-ups", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", page: "Browser",
        group: "Sites" }),
      expect.objectContaining({ name: "browser.askWhereToSave", type: { kind: "Boolean" }, default: false, page: "Browser", group: "Downloads" }),
      expect.objectContaining({ name: "browser.blockAds", type: { kind: "Boolean" }, default: true, page: "Browser", group: "Ads and trackers" }),
      expect.objectContaining({ name: "browser.runScriptlets", type: { kind: "Boolean" }, default: true, page: "Browser", group: "Ads and trackers" }),
      expect.objectContaining({ name: "browser.unblockedSites", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", page: "Browser", group: "Ads and trackers" }),
      expect.objectContaining({ name: "browser.stopTracking", type: { kind: "Boolean" }, default: true, page: "Browser", group: "Ads and trackers" }),
      expect.objectContaining({ name: "browser.trackingSites", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", page: "Browser", group: "Ads and trackers" }),
      expect.objectContaining({ name: "browser.saveHistory", type: { kind: "Boolean" }, default: true, page: "Browser", group: "History" }),
      expect.objectContaining({ name: "browser.siteData", type: { kind: "Action", command: "browser.deleteSiteData", label: "Delete what sites saved…" }, default: null, page: "Browser",
        group: "Site data" }),
      expect.objectContaining({ name: "browser.newTabPage", type: { kind: "Boolean" }, default: true, page: "Browser", group: "New tab" }),
      expect.objectContaining({ name: "browser.startTabs", default: "LastTabs", page: "Browser", group: "Tabs", type: { kind: "Choice",
        options: [{ value: "LastTabs", title: "My tabs from last time" }, { value: "LastTabsAndNewTab", title: "My tabs from last time and a new tab" }, { value: "NewTab", title: "A new tab" },
          { value: "EmptyTab", title: "An empty tab" }, { value: "ChosenPage", title: "A page I choose" }] } }),
      expect.objectContaining({ name: "browser.startPage", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", shownWhile: { setting: "browser.startTabs", value: "ChosenPage" }, page: "Browser", group: "Tabs" }),
      expect.objectContaining({ name: "browser.lastTab", default: "NoTab", page: "Browser", group: "Tabs", type: { kind: "Choice",
        options: [{ value: "CloseWindow", title: "Close the window", shownWith: "BrowserModule" }, { value: "NoTab", title: "Show no tab" }, { value: "NewTab", title: "Open a new tab" }] } }),
      expect.objectContaining({ name: "browser.tabSleep", title: "Let unused tabs sleep", type: { kind: "Boolean" }, default: true, page: "Browser", group: "Tabs" }),
      expect.objectContaining({ name: "browser.sleepAfter", title: "Sleep after", default: "60", page: "Browser", group: "Tabs", type: { kind: "Choice",
        options: [{ value: "30", title: "30 minutes" }, { value: "60", title: "1 hour" }, { value: "180", title: "3 hours" }, { value: "1440", title: "1 day" }] } }),
      expect.objectContaining({ name: "browser.awakeSites", title: "Sites that stay awake", type: { kind: "Text", maxLength: 4000, checked: true }, default: "", page: "Browser", group: "Tabs" }),
      expect.objectContaining({ name: "browser.pageZoom", default: "100", page: "Browser", group: "Pages", type: { kind: "Choice",
        options: [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200].map(t => ({ value: String(t), title: `${String(t)}%` })) } })
    ], pages: [{ name: "browser.filterLists", title: "Filter lists" }] });
  });
});

describe("module.json's window contributions", () => {
  it("declares the page, history and bookmarks documents and their commands, which the window part registers", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({
      contributes: { documents: ["browser.page", "browser.history", "browser.bookmarks"], commands: ["browser.openPage", "browser.closePage", "browser.newPage", "browser.newPageInGroup", "browser.shareTab", "browser.stopSharingTab", "browser.search",
        "browser.showHistory", "browser.showBookmarks", "browser.reopenClosedTab", "browser.duplicateTab", "browser.deleteSiteData", "browser.makeDefault",
        "browser.openInTab", "browser.openPicture", "browser.openOutside", "browser.goBack", "browser.goForward", "browser.reload", "browser.findOnPage", "browser.putTabToSleep"] }
    });
  });

  it("declares Duplicate tab first in a tab's menu, and the page document's tab row place, with the new page command and the share submenu, where only Stop sharing is the module's own, New tab in this group on a group's card, and its groups in the menu of a page, and the row before a tab's Close that puts it to sleep", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { menus: ["browser.pageTabRow", "browser.pageShare"] } });
    expect(await readDeclarationAsync("../menus.json")).toEqual({
      places: [{ name: "browser.pageTabRow", title: "Page tab row" }, { name: "browser.pageShare", title: "Let a teammate use this tab", icon: "group_add" }],
      groups: [
        { name: "browser.tabDuplicate", place: "desktop.tab", before: "desktop.tabArrange", items: [{ command: "browser.duplicateTab" }] },
        { name: "browser.pageTabRowNew", place: "browser.pageTabRow", items: [{ command: "browser.newPage" }] },
        { name: "browser.tabSetNew", place: "desktop.tabSet", items: [{ command: "browser.newPageInGroup" }] },
        { name: "browser.pageTabRowShare", place: "browser.pageTabRow", items: [{ submenu: "browser.pageShare" }] },
        { name: "browser.pageShareStop", place: "browser.pageShare", items: [{ command: "browser.stopSharingTab" }] },
        { name: "browser.pageLink", place: "desktop.page", before: "desktop.pageLink", dynamic: true },
        { name: "browser.pagePicture", place: "desktop.page", before: "desktop.pagePicture", dynamic: true },
        { name: "browser.pageSearch", place: "desktop.page", after: "desktop.pageEditing", dynamic: true },
        { name: "browser.pageGo", place: "desktop.page", before: "desktop.pageAddress", dynamic: true },
        { name: "browser.tabSleep", place: "desktop.tab", before: "desktop.tabClose", items: [{ command: "browser.putTabToSleep" }] }
      ]
    });
  });

  it("declares the status bar item of each agent's open pages, which the window part registers", async () => {
    expect(await readDeclarationAsync("../module.json")).toMatchObject({ contributes: { statusBarItems: ["browser.agentPages"] } });
  });
});

describe("webViews.json", () => {
  it("opens saved web pages in the person's links profile", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ savedPageProfile: Resources.linkProfile });
  });

  it("lets a page ask the person for the camera, the microphone and what they copied, and get the files they give it", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ permissions: ["Camera", "Microphone", "ClipboardRead"], fileUploads: true, videoButton: true });
  });

  it("tells the person that a page waits for their security key", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ securityKeys: true });
  });

  it("lets the person's press on a link open another app", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ appLinks: true });
  });

  it("declares the pane's keys the window part takes from its views: reload on Ctrl+R and F5, and Cmd+R on macOS, a new page on Ctrl+T, the tab closed last on Ctrl+Shift+T, the address field on Ctrl+L, find on Ctrl+F, the zoom's reset on Ctrl+0, and the developer tools on F12 and Ctrl+Shift+I, and Cmd+Option+I on macOS", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ keys: [{ name: "reload", keys: ["Mod+R", "F5"], macKeys: ["Mod+R"] }, { name: "newPage", keys: ["Mod+T"] },
      { name: "reopen", keys: ["Mod+Shift+T"] },
      { name: "focusAddress", keys: ["Mod+L"] }, { name: "find", keys: ["Mod+F"] }, { name: "resetZoom", keys: ["Mod+0"] },
      { name: "developerTools", keys: ["F12", "Mod+Shift+I"], macKeys: ["Mod+Alt+I"] }] });
  });

  it("declares that it sets its pages' privacy and keeps their connections apart by site", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ privacy: { settings: true, partitionConnections: true } });
  });

  it("declares that its pages move through their own history", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ history: true });
  });

  it("declares Escape as the loading key that stops a loading page, which reaches the page once it has loaded", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ loadingKeys: [{ name: "stop", keys: ["Escape"] }] });
  });

  it("names the browser that sites see, NoldovaBrowser, at the package's own version", async () => {
    const version = JsonReader.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")).readString("version");

    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ browser: { name: "NoldovaBrowser", version } });
  });

  it("declares the debugging calls and the events the built tools send and take, and takes its views' new windows", async () => {
    const methods: readonly string[] = ["Page.enable", "Page.getFrameTree", "Page.getNavigationHistory", "Page.getLayoutMetrics", "Page.createIsolatedWorld",
      "Page.captureScreenshot", "Runtime.enable", "Runtime.disable", "Runtime.discardConsoleEntries", "Runtime.addBinding", "Runtime.callFunctionOn", "Runtime.releaseObject", "Log.enable",
      "Accessibility.getFullAXTree", "Accessibility.getPartialAXTree", "Accessibility.enable", "Accessibility.disable",
      "Accessibility.getChildAXNodes", "DOM.getDocument", "DOM.querySelector", "DOM.resolveNode", "DOM.describeNode", "DOM.scrollIntoViewIfNeeded", "DOM.getContentQuads",
      "DOM.getNodeForLocation", "DOM.focus", "Emulation.setDeviceMetricsOverride", "Emulation.clearDeviceMetricsOverride", "Input.dispatchMouseEvent", "Input.dispatchKeyEvent",
      "Input.insertText"];

    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({
      methods: methods.map(t => ({ name: t })),
      events: ["Page.loadEventFired", "Page.frameRequestedNavigation", "Page.frameStartedNavigating", "Page.frameStoppedLoading", "Page.frameNavigated", "Page.navigatedWithinDocument", "Runtime.consoleAPICalled", "Runtime.exceptionThrown", "Runtime.executionContextCreated",
        "Runtime.executionContextDestroyed", "Runtime.executionContextsCleared", "Runtime.bindingCalled", "Log.entryAdded"],
      newWindows: true
    });
  });

  it("holds the bounds that keep the tools' calls to what they send: whole documents read once, three clicks, short key texts, bounded captures, a tree read a node's children at a time, the focused element, and a node with its relatives", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ methods: expect.arrayContaining([
      { name: "DOM.getDocument", parameters: { depth: { required: true, values: [0] }, pierce: { required: true, values: [true] } } },
      { name: "DOM.querySelector", parameters: { nodeId: { required: true, minimum: 1 }, selector: { required: true, values: [":focus"] } } },
      { name: "Accessibility.getPartialAXTree", parameters: { backendNodeId: { minimum: 1 }, nodeId: { minimum: 1 }, fetchRelatives: { required: true, values: [false] } } },
      { name: "Accessibility.getChildAXNodes", parameters: { id: { required: true, maxLength: 64 } } },
      { name: "DOM.resolveNode", parameters: { backendNodeId: { required: true, minimum: 1 }, executionContextId: { required: true, minimum: 1 } } },
      { name: "DOM.describeNode", parameters: { backendNodeId: { minimum: 1 }, objectId: { maxLength: 128 }, depth: { values: [-1, 1] }, pierce: { values: [true] } } },
      expect.objectContaining({ name: "Input.dispatchMouseEvent", parameters: expect.objectContaining({ clickCount: expect.objectContaining({ minimum: 1, maximum: 3 }),
        button: expect.objectContaining({ values: ["left", "middle", "right"] }) }) }),
      expect.objectContaining({ name: "Input.dispatchKeyEvent", parameters: expect.objectContaining({ text: expect.objectContaining({ maxLength: 2 }),
        modifiers: expect.objectContaining({ maximum: 15 }) }) }),
      { name: "Emulation.setDeviceMetricsOverride", parameters: { width: { required: true, values: [1280] }, height: { required: true, values: [800] },
        deviceScaleFactor: { required: true, values: [0] }, mobile: { required: true, values: [false] } } },
      { name: "Input.insertText", parameters: { text: { required: true, maxLength: 10000 } } },
      expect.objectContaining({ name: "Page.captureScreenshot", parameters: expect.objectContaining({
        format: { required: true, values: ["png", "jpeg"] },
        quality: expect.objectContaining({ minimum: 20, maximum: 80 }),
        clip: expect.objectContaining({ required: true, fields: expect.objectContaining({ width: expect.objectContaining({ required: true, maximum: 4096 }),
          height: expect.objectContaining({ required: true, maximum: 4096 }), scale: expect.objectContaining({ required: true, maximum: 1 }) }) })
      }) }),
      { name: "Runtime.enable" }, { name: "Runtime.disable" }, { name: "Runtime.discardConsoleEntries" }, { name: "Log.enable" }
    ]) });
  });

  it("lets the module make only its one world, without universal access, bind only the change script's binding in its world, and run only the change script's function, the page text check, the element facts, the snapshot, the field selection and the focused element, by value and silent", async () => {
    expect(await readDeclarationAsync("../webViews.json")).toMatchObject({ methods: expect.arrayContaining([
      { name: "Page.createIsolatedWorld", parameters: { frameId: { required: true, maxLength: 64 },
        worldName: { required: true, values: ["noldova-browser-changes"] }, grantUniveralAccess: { required: true, values: [false] } } },
      { name: "Runtime.addBinding", parameters: { name: { required: true, values: ["noldovaBrowserChanged"] },
        executionContextName: { required: true, values: ["noldova-browser-changes"] } } },
      { name: "Runtime.callFunctionOn", parameters: {
        functionDeclaration: { required: true, values: [PageChangeScript.functionDeclaration, PageTextScript.functionDeclaration, ElementFactsScript.functionDeclaration,
          PageSnapshotScript.functionDeclaration, FieldSelectScript.functionDeclaration,
          FocusedElementScript.functionDeclaration] },
        uniqueContextId: { maxLength: 64 }, objectId: { maxLength: 128 },
        arguments: {}, returnByValue: { required: true, values: [true, false] }, silent: { required: true, values: [true] }
      } },
      { name: "Runtime.releaseObject", parameters: { objectId: { required: true, maxLength: 128 } } }
    ]) });
  });
});
