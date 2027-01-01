# @noldova/browser

The browser module for apps on [Noldova Desktop](https://github.com/noldova-com/desktop): web pages as documents in the app's window, and agent tools that read and act on them through permission requests.
It holds the module's `module.json`, `settings.json`, `menus.json`, `webViews.json` and `scriptlets.json`, and its runtime part, which runs the agent tools, judges each action's risk and keeps each workspace's allowed origins.

It exports `./runtime`, the runtime part, and `./window`, which re-exports the published API of the window part, [`@noldova/browser.window`](https://github.com/noldova-com/browser/tree/main/src/noldova.browser.window).
It pins that package and [`@noldova/browser.protocol`](https://github.com/noldova-com/browser/tree/main/src/noldova.browser.protocol) at its own version.

[documents/ARCHITECTURE.md](https://github.com/noldova-com/browser/blob/main/documents/ARCHITECTURE.md) says how it is built and what an app configures, [documents/SECURITY-MODEL.md](https://github.com/noldova-com/browser/blob/main/documents/SECURITY-MODEL.md) what a page can't make an agent do, and the [README](https://github.com/noldova-com/browser#readme) how to build and test it.
It is licensed under the [MIT License](https://github.com/noldova-com/browser/blob/main/LICENSE).

## Contributions

- **Tools:** `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_press_key`, `browser_screenshot`, `browser_console`, `browser_wait_for` and `browser_tabs`.
  Each action on a page is judged by its risk, and one above low raises a permission request, which the app's policy decides whether to ask the person; those that read a page raise one only for a new site in a shared tab.
- **Methods:** the `browser.*` methods in `module.json`, which the window part calls for typed addresses, searches and their suggestions, its pages, shared tabs, the history, bookmarks, closed tabs, kept groups, zoom, ad blocking and its lists, browsing data and the app's name.
- **Events:** `browser.pageActivity`, what an agent is doing on a page, `browser.pageShares` for direct session shares, `browser.listedPages` for the person's tabs that open only the allowed sites because of an agent, `browser.targetSharesChanged` for changes to registered recipients, `browser.iconsCleared` for the workspace whose tab icons were cleared, `browser.pageBlocking` for what was blocked on a page, and `browser.filterListsChanged`, `browser.historyChanged`, `browser.siteZoomsChanged`, `browser.bookmarksChanged`, `browser.closedPagesChanged` and `browser.tabGroupsChanged` for changes to each, and `browser.tabGroupsCleared` for the tabs the closed groups still have once the person cleared any of the history.
- **Notifications:** `browser.siteDataNotDeleted`, that something the person chose to clear wasn't, where the tab or the window they chose it in has closed.
- **Service:** `browser.shareTargets` version 1 lets the app register a recipient and bind successive tool sessions to its shared tabs.
- **Settings:** On the Browser page, the Links group shows only `browser.defaultBrowser` in a browser app.
  In other apps it shows `browser.linkClick`, `browser.linkMiddleClick` and `browser.systemSites` instead.
  The page also has `browser.searchEngine` and `browser.searchSuggestions` on its Search group, `browser.agentTools` on its Agents group in an app with agents, `browser.localSites` and `browser.popupSites` on its Sites group, `browser.askWhereToSave` on its Downloads group, `browser.blockAds`, `browser.runScriptlets`, `browser.unblockedSites`, `browser.stopTracking` and `browser.trackingSites` on its Ads and trackers group, `browser.saveHistory` on its History group, `browser.newTabPage` on its New tab group, `browser.startTabs`, `browser.startPage` and `browser.lastTab` on its Tabs group, `browser.siteData`, the button that deletes what sites saved, on its Site data group and `browser.pageZoom` on its Pages group, as `settings.json` declares them.
  The settings page `browser.filterLists` shows and updates the ad blocker's lists.
- **Window:** the `browser.page`, `browser.history` and `browser.bookmarks` documents, the `browser.openPage`, `browser.closePage`, `browser.newPage`, `browser.reopenClosedTab`, `browser.duplicateTab`, `browser.showHistory`, `browser.showBookmarks`, `browser.shareTab`, `browser.stopSharingTab`, `browser.search`, `browser.makeDefault` and `browser.deleteSiteData` commands, the rows on a page's right-click menu with their commands, the page's tab row place `browser.pageTabRow`, which `menus.json` declares with `browser.newPage` and the submenu `browser.pageShare` in it, where the app adds a row for each session or registered recipient, and the `browser.agentPages` status-bar item, which says how many pages each agent has open in the window.
- **Web views:** in `webViews.json`, the pane's keys, the debugging calls and events the tools send and take, with the bounds on their parameters, its views' new windows and the browser that sites see.

## Data

The runtime part's migrations, which [runtime-part.ts](https://github.com/noldova-com/browser/blob/main/src/noldova.browser/src/runtime-part.ts) lists, make the tables of the module's database, such as those for the allowed origins, the open pages and the bookmarks.
The history has a file of its own, `history.sqlite`, with the visits, their sites' icons, the names of the sites the person removed, the zoom of each site and the closed tab groups.

## Behaviour

[documents/ARCHITECTURE.md](https://github.com/noldova-com/browser/blob/main/documents/ARCHITECTURE.md) says how pages, profiles, origins, typed addresses and the agent tools behave, and [documents/SECURITY-MODEL.md](https://github.com/noldova-com/browser/blob/main/documents/SECURITY-MODEL.md) what each tool's risk is and what it refuses.
