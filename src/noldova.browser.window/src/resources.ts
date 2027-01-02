/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AddressKind, AddressKinds, AddressLimits, type BlockedHost, BlockingState, PageAction, type PageActivity, PageActivityState, type PageBlocking,
  TypedAddressRefusal } from "@noldova/browser.protocol";
import { WebViewDownloadFailure, WebViewDownloadState, WebViewMenuMedia, WebViewPermission, WebViewPermissionSetting } from "@noldova/desktop.protocol";
import { type IconName, SelectOption } from "@noldova/ui.components.angular";

import { AddressRefusal } from "./app/enums/address-refusal.ts";
import { ClearingChoice } from "./app/enums/clearing-choice.ts";
import { HistoryRange } from "./app/enums/history-range.ts";
import { PageStateAction } from "./app/enums/page-state-action.ts";
import { PaneState } from "./app/enums/pane-state.ts";
import { RefusalCause } from "./app/enums/refusal-cause.ts";
import { RefusedRequest } from "./app/enums/refused-request.ts";
import { ZoomStep } from "./app/enums/zoom-step.ts";
import { KeyShortcut } from "./app/models/key-shortcut.ts";
import { PageStateText } from "./app/models/page-state-text.ts";
import type { DownloadRow } from "./app/models/download-row.ts";
import type { PaneStatus } from "./app/models/pane-status.ts";
import type { RefusedPage } from "./app/models/refused-page.ts";

export class Resources {
  public static readonly moduleId: string = "browser";
  public static readonly opaqueOrigin: string = "null";
  public static readonly blankPage: string = "about:blank";
  public static readonly pageDocument: string = "browser.page";
  public static readonly openPageCommand: string = "browser.openPage";
  public static readonly closePageCommand: string = "browser.closePage";
  public static readonly newPageCommand: string = "browser.newPage";
  public static readonly searchCommand: string = "browser.search";
  public static readonly openInTabCommand: string = "browser.openInTab";
  public static readonly openPictureCommand: string = "browser.openPicture";
  public static readonly openOutsideCommand: string = "browser.openOutside";
  public static readonly goBackCommand: string = "browser.goBack";
  public static readonly goForwardCommand: string = "browser.goForward";
  public static readonly reloadCommand: string = "browser.reload";
  public static readonly findCommand: string = "browser.findOnPage";
  public static readonly personInputEvents: readonly string[] = ["keydown", "pointerdown"];
  public static readonly goCommands: readonly string[] = [Resources.goBackCommand, Resources.goForwardCommand, Resources.reloadCommand, Resources.findCommand];
  public static readonly pageLinkGroup: string = "browser.pageLink";
  public static readonly pagePictureGroup: string = "browser.pagePicture";
  public static readonly pageSearchGroup: string = "browser.pageSearch";
  public static readonly pageGoGroup: string = "browser.pageGo";
  // The arguments Noldova Desktop gives a page's menu.
  public static readonly viewArgument: string = "view";
  public static readonly linkArgument: string = "link";
  public static readonly mediaArgument: string = "media";
  public static readonly mediaAddressArgument: string = "mediaAddress";
  public static readonly selectionArgument: string = "selection";
  public static readonly isEditableArgument: string = "isEditable";
  public static readonly addressArgument: string = "url";
  public static readonly pageParts: readonly WebViewMenuMedia[] = [WebViewMenuMedia.Image, WebViewMenuMedia.Video, WebViewMenuMedia.Audio];
  public static readonly openInTab: string = "Open in a new tab";
  public static readonly openInTabGlyph: IconName = "tab_new_right";
  public static readonly openPicture: string = "Open picture in a new tab";
  public static readonly unshownPattern: RegExp = /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu;
  public static readonly searchForLength: number = 32;
  public static readonly pageTabRowPlace: string = "browser.pageTabRow";
  public static readonly shareTabCommand: string = "browser.shareTab";
  public static readonly shareTabTitle: string = "Let a teammate use this tab";
  public static readonly stopSharingTabCommand: string = "browser.stopSharingTab";
  public static readonly shareChanged: string = "The tab’s share could not be confirmed. Check who has access and try again.";
  public static readonly stopSharingTabTitle: string = "Stop sharing this tab";
  public static readonly stopSharingGlyph: IconName = "stop_screen_share";
  public static readonly sharedGlyph: IconName = "group";
  public static readonly agentPagesItem: string = "browser.agentPages";
  public static readonly agentPagesSeparator: string = ", ";
  public static readonly openPageTitle: string = "Open a page";
  public static readonly closePageTitle: string = "Close a page";
  public static readonly searchTitle: string = "Search the web";
  public static readonly newPageInGroupCommand: string = "browser.newPageInGroup";
  public static readonly newPageInGroupTitle: string = "New tab in this group";
  public static readonly newPageGlyph: IconName = "add";
  public static readonly historyDocument: string = "browser.history";
  public static readonly historyInstance: string = "history";
  public static readonly historyTitle: string = "History";
  public static readonly historyGlyph: IconName = "history";
  public static readonly securityKeyGlyph: IconName = "security_key";
  public static readonly appLinkGlyph: IconName = "open_in_new";
  public static readonly historyNote: string = "History";
  public static readonly historyListing: string = "The runtime part's history entries aren't in the expected form.";
  public static readonly showHistoryCommand: string = "browser.showHistory";
  public static readonly showHistoryTitle: string = "Show history";
  public static readonly defaultBrowserSetting: string = "browser.defaultBrowser";
  public static readonly makeDefaultCommand: string = "browser.makeDefault";
  public static readonly makeDefaultTitle: string = "Make this the default browser";
  public static readonly deleteSiteDataCommand: string = "browser.deleteSiteData";
  public static readonly deleteSiteDataTitle: string = "Delete what sites saved…";
  public static readonly deletingSiteData: string = "Deleting…";
  public static readonly tryClearingAgain: string = "Try again. If that doesn't help, restart the app and try once more.";
  public static readonly siteDataNotDeleted: string = `Not everything was deleted, so you may still be signed in to some sites. ${Resources.tryClearingAgain}`;
  public static readonly siteDataSetting: string = "browser.siteData";
  public static readonly saveHistorySetting: string = "browser.saveHistory";
  public static readonly openSettingsCommand: string = "desktop.openSettings";
  public static readonly settingsPageArgument: string = "page";
  public static readonly browserSettingsPage: string = "Browser";
  public static readonly settingsTitle: string = "Settings";
  public static readonly settingsGlyph: IconName = "settings";
  public static readonly openSettings: string = "Open Settings";
  // How long the person points at a link before its address shows, so moving over many links doesn't flicker.
  public static readonly linkLabelDelayMilliseconds: number = 100;
  // The label's height, its distance from the page's edges, the room on the page's right side, where its scrollbar is, and the least distance
  // from the mouse, in rem.
  public static readonly linkLabelHeight: number = 1.5;
  public static readonly linkLabelEdge: number = 0.375;
  public static readonly linkLabelEndEdge: number = 1;
  public static readonly linkLabelDistance: number = 1;
  public static readonly linkLabelEndClass: string = "nol-browser-link-label-end-side";
  public static readonly linkLabelCutClass: string = "nol-browser-link-label-cut";
  // How many pixels the parts' widths together may be over the label's by the engine's rounding.
  public static readonly linkLabelRounding: number = 0.1;
  // The greatest number of characters after the place where the label cuts an address.
  public static readonly linkEndLength: number = 16;
  public static readonly secureProtocol: string = "https:";
  public static readonly fileFailureCode: number = -6;
  public static readonly closedFile: string = "ERR_FILE_ACCESS_DENIED";
  public static readonly fileProtocol: string = "file:";
  public static readonly hostOpening: string = "//";
  public static readonly pageAnchorPrefix: string = "--";
  public static readonly historySearchDelayMilliseconds: number = 150;
  public static readonly historyChangeDelayMilliseconds: number = 250;
  public static readonly visitDelayMilliseconds: number = 50;
  public static readonly longestTooltipAddress: number = 300;
  public static readonly middleButton: number = 1;
  public static readonly removeKeys: readonly string[] = ["Delete", "Backspace"];
  public static readonly rowSteps: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1, Home: -Infinity, End: Infinity };
  public static readonly searchHistory: string = "Search history";
  public static readonly clearHistory: string = "Clear history…";
  public static readonly clearHistoryTitle: string = "Clear history?";
  public static readonly clearHistoryDetail: string = "This removes all pages from the history on this computer, and your closed tabs and groups. You stay signed in.";
  public static readonly historyOff: string = "Saving is off, so pages you visit now aren't added.";
  public static readonly historyNotRead: string = "The history couldn't be read. Start the app again, or clear the history.";
  public static readonly noHistory: string = "Pages you visit in tabs of your own appear here. Pages a teammate opens don't.";
  public static readonly noHistoryInBrowserApp: string = "Pages you visit appear here.";
  public static readonly bookmarksDocument: string = "browser.bookmarks";
  public static readonly bookmarksInstance: string = "bookmarks";
  public static readonly bookmarksTitle: string = "Bookmarks";
  public static readonly bookmarksGlyph: IconName = "bookmarks";
  public static readonly bookmarkNote: string = "Bookmark";
  public static readonly bookmarkGlyph: IconName = "star";
  public static readonly malformedBookmarks: string = "The runtime part's bookmarks aren't in the expected form.";
  public static readonly showBookmarksCommand: string = "browser.showBookmarks";
  public static readonly showBookmarksTitle: string = "Show bookmarks";
  public static readonly bookmarkChangeDelayMilliseconds: number = 50;
  public static readonly showOnNewTab: string = "Show on the new tab page";
  public static readonly emptyPageHint: string = "Search or type an address";
  public static readonly favorites: string = "Favorites";
  public static readonly recentlyClosed: string = "Recently closed";
  public static readonly keptGroups: string = "Closed groups";
  public static readonly closedGroupsId: string = "nol-browser-closed-groups-";
  public static readonly closedGroupStopSelector: string = "[data-key]";
  public static readonly unnamedGroup: string = "Unnamed group";
  public static readonly unknownGroupColor: string = "light-dark(#727272, #9D9D9D)";
  public static readonly searchableGroups: number = 10;
  public static readonly shownGroupIcons: number = 5;
  public static readonly menuGroups: number = 3;
  public static readonly menuClosedPages: number = 8;
  public static readonly undoKey: string = "z";
  public static readonly undo: string = "Undo";
  public static readonly deleteGroup: string = "Delete";
  public static readonly deleteGlyph: IconName = "delete";
  public static readonly foldedGlyph: IconName = "chevron_right";
  public static readonly unfoldedGlyph: IconName = "keyboard_arrow_down";
  public static readonly searchGroups: string = "Search closed groups";
  public static readonly noClosedGroups: string = "No closed groups yet";
  public static readonly noGroupFound: string = "No closed group or tab in one holds this.";
  public static readonly allClosedGroups: string = "All closed groups";
  public static readonly groupsTitle: string = "Groups";
  public static readonly tabsTitle: string = "Tabs";
  public static readonly millisecondsADay: number = 86_400_000;
  public static readonly groupColors: Readonly<Record<string, string>> = {
    Green: "light-dark(#1B7A4B, #3FB97A)", Blue: "light-dark(#3451B2, #7C9BFF)", Purple: "light-dark(#7C4DDB, #B79BFF)", Orange: "light-dark(#A85A00, #E3A33B)", Red: "light-dark(#B3261E, #F48771)",
    Grey: "light-dark(#727272, #9D9D9D)"
  };
  public static readonly newPageId: string = "nol-browser-new-page-";
  public static readonly closedPagesId: string = "-closed";
  public static readonly newPageButtonSelector: string = "button";
  public static readonly newTabPageSetting: string = "browser.newTabPage";
  public static readonly startTabsSetting: string = "browser.startTabs";
  public static readonly startPageSetting: string = "browser.startPage";
  public static readonly lastTabSetting: string = "browser.lastTab";
  public static readonly noTab: string = "No tab is open";
  // How long a closing window shows nothing before it says again that no tab is open, for a person who kept it open.
  public static readonly closingPauseMilliseconds: number = 1000;
  public static readonly pageZoomSetting: string = "browser.pageZoom";
  public static readonly reopenCommand: string = "browser.reopenClosedTab";
  public static readonly reopenTitle: string = "Reopen closed tab";
  public static readonly reopenGlyph: IconName = "undo";
  public static readonly duplicateCommand: string = "browser.duplicateTab";
  public static readonly duplicateTitle: string = "Duplicate tab";
  public static readonly duplicateGlyph: IconName = "tab_duplicate";
  public static readonly shownFavorites: number = 12;
  public static readonly shownClosedPages: number = 8;
  // Stands for the start that addresses beside each other have in common.
  public static readonly leftOutPath: string = "/…";
  public static readonly addressHostPattern: RegExp = /^[^/?#]*\/\/[^/?#]*/u;
  public static readonly addressPartPattern: RegExp = /(?=[/?&#])/u;
  public static readonly malformedClosedPages: string = "The runtime part's closed tabs aren't in the expected form.";
  public static readonly topFolder: string = "";
  public static readonly folderSeparator: string = " / ";
  public static readonly dropMiddle: number = 0.5;
  public static readonly dropEdge: number = 0.25;
  public static readonly shownBookmarks: number = 500;
  public static readonly bookmarkBoxId: string = "nol-browser-bookmark-box-";
  public static readonly bookmarkDialogId: string = "nol-browser-bookmark-dialog-";
  public static readonly bookmarkUrlId: string = "-url";
  public static readonly bookmarkProblemId: string = "-problem";
  public static readonly bookmarkInitialFocus: string = ".nol-browser-bookmark-name";
  public static readonly touchPointer: string = "touch";
  public static readonly unaskedBookmarks: number = 10;
  public static readonly folderGlyph: IconName = "folder";
  public static readonly openFolderGlyph: IconName = "folder_open";
  public static readonly newFolderGlyph: IconName = "create_new_folder";
  public static readonly closedFolderGlyph: IconName = "keyboard_arrow_right";
  public static readonly expandedFolderGlyph: IconName = "keyboard_arrow_down";
  public static readonly removeGlyph: IconName = "delete";
  public static readonly addBookmark: string = "Add to bookmarks";
  public static readonly editBookmark: string = "Edit bookmark";
  public static readonly removeBookmark: string = "Remove from bookmarks";
  public static readonly bookmarkAdded: string = "Added to bookmarks.";
  public static readonly bookmarkRemoved: string = "Removed from bookmarks.";
  public static readonly bookmarkNotAdded: string = "This page couldn't be added to bookmarks. Its address may be too long, or the bookmarks are full.";
  public static readonly bookmarkNotMoved: string = "The bookmark wasn't moved.";
  public static readonly bookmarkName: string = "Name";
  public static readonly bookmarkFolder: string = "Folder";
  public static readonly done: string = "Done";
  public static readonly save: string = "Save";
  public static readonly remove: string = "Remove";
  public static readonly newFolder: string = "New folder";
  public static readonly newFolderInside: string = "New folder inside…";
  public static readonly newFolderButton: string = "New folder…";
  public static readonly editFolder: string = "Edit folder";
  public static readonly editKept: string = "Edit…";
  public static readonly openAll: string = "Open all";
  public static readonly openAllMenu: string = "Open all in new tabs";
  public static readonly searchBookmarks: string = "Search bookmarks";
  public static readonly bookmarksNotRead: string = "The bookmarks couldn't be read. Start the app again.";
  public static readonly noBookmarks: string = "Press the star in the address field to keep a page here.";
  public static readonly removeFolderTitle: string = "Remove folder?";
  public static readonly bookmarkAddressNotWeb: string = "Enter the whole address, starting with https:// or http://.";
  public static readonly bookmarkAddressTaken: string = "Another bookmark has this address.";
  public static readonly bookmarkNotSaved: string = "This wasn't saved. The bookmark may be gone, its address may be too long, or the bookmarks are full.";
  public static readonly today: string = "Today";
  public static readonly yesterday: string = "Yesterday";
  public static readonly openVisit: string = "Open in a new tab";
  public static readonly removeVisit: string = "Remove from history";
  public static readonly showMoreHistory: string = "Show more";
  public static readonly documentArgument: string = "document";
  public static readonly instanceArgument: string = "instance";
  public static readonly tabArgument: string = "tab";
  public static readonly pageTabPrefix: string = "document/browser.page/";
  public static readonly whitespacePattern: RegExp = /\s+/gu;
  public static readonly linkClickSetting: string = "browser.linkClick";
  public static readonly linkMiddleClickSetting: string = "browser.linkMiddleClick";
  public static readonly systemSitesSetting: string = "browser.systemSites";
  public static readonly localSitesSetting: string = "browser.localSites";
  public static readonly popupSitesSetting: string = "browser.popupSites";
  public static readonly tabSleepSetting: string = "browser.tabSleep";
  public static readonly sleepAfterSetting: string = "browser.sleepAfter";
  public static readonly awakeSitesSetting: string = "browser.awakeSites";
  public static readonly minute: number = 60_000;
  public static readonly sleepCheckInterval: number = 60_000;
  public static readonly sleepRowInterval: number = 1_000;
  public static readonly asleep: string = "asleep";
  public static readonly sleepTabCommand: string = "browser.putTabToSleep";
  public static readonly sleepTabTitle: string = "Put to sleep";
  public static readonly sleepTabGlyph: IconName = "bedtime";
  public static readonly askWhereToSaveSetting: string = "browser.askWhereToSave";
  public static readonly searchEngineSetting: string = "browser.searchEngine";
  public static readonly searchSuggestionsSetting: string = "browser.searchSuggestions";
  public static readonly unblockedSitesSetting: string = "browser.unblockedSites";
  public static readonly trackingSitesSetting: string = "browser.trackingSites";
  public static readonly filterListsPage: string = "browser.filterLists";
  public static readonly wwwPrefix: string = "www.";
  public static readonly updateListsRow: string = "browser.filterLists.update";
  public static readonly filterListsTitle: string = "Filter lists";
  public static readonly filterListsDescription: string = "Block ads and trackers works from these lists and updates them once a day.";
  public static readonly updateLists: string = "Update now";
  public static readonly updatingLists: string = "Updating…";
  public static readonly listsNeverUpdated: string = "Not downloaded yet";
  public static readonly listsNotUpdated: string = "Not every list could be updated, so those keep the version they had. Browser tries again within an hour, or update again now.";
  public static readonly scriptletsMissing: string = "The lists are up to date, but the scriptlets are still missing, so some ads can still show. Browser tries again within an hour, or update again now.";
  public static readonly listsNotUpdatedScriptletsMissing: string = "Not every list could be updated, so those keep the version they had, and the scriptlets are still missing, so some ads can still show. Browser tries again within an hour, or update again now.";
  public static readonly listsNotDownloaded: string = "The lists couldn't be downloaded, so nothing is blocked yet. Check the connection and update again.";
  public static readonly blockingGlyph: IconName = "shield";
  public static readonly blockingOffGlyph: IconName = "remove_moderator";
  public static readonly nothingBlocked: string = "No requests blocked on this page";
  public static readonly mostNamedHosts: number = 3;
  public static readonly siteNotBlocked: string = "Ads and trackers aren't blocked on this site";
  public static readonly siteDetailsGlyph: IconName = "tune";
  public static readonly siteDetails: string = "Site details";
  public static readonly closeSiteDetails: string = "Close site details";
  public static readonly blockAds: string = "Block ads and trackers";
  public static readonly httpsAddress: string = "HTTPS address";
  public static readonly httpAddress: string = "HTTP address";
  public static readonly noFilterLists: string = "Nothing is blocked until the filter lists are downloaded";
  public static readonly stopTracking: string = "Stop cross-site tracking";
  public static readonly trackingStopped: string = "Cross-site tracking is stopped on this site";
  public static readonly trackingNotStopped: string = "Cross-site tracking isn't stopped on this site";
  public static readonly trackingStoppedDetail: string = "Other sites' cookies are blocked here. If you can't sign in, or part of the page doesn't work, turn this off.";
  public static readonly trackingNotStoppedDetail: string = "Other sites can use their cookies here, and see which page you're on.";
  public static readonly trackingKeptDetail: string = "Other sites' cookies are blocked here. This can't be turned off for an address written like this one.";
  public static readonly trackingMayBeOffDetail: string = "This page may have loaded without this. Reload it to be sure other sites' cookies are blocked here.";
  public static readonly trackingMayBeOnDetail: string = "This page may have loaded with this still on. Reload it to turn it off here.";
  public static readonly trackingNeedsReload: string = "Reload the page to apply your choice about cross-site tracking";
  public static readonly blockingReloads: string = "Changing these settings can reload this site's open pages. Unsaved text there is lost.";
  public static readonly linkProfile: string = "links";
  public static readonly openPageArguments: string = "browser.openPage needs { profileKey?, url?, instance? }: a profile key of lowercase letters, digits and hyphens other than links, or none for the person's own browsing, the address as text, and the instance as a lowercase UUID, with a profile key.";
  public static readonly closePageArguments: string = "browser.closePage needs { profileKey, instance }: the profile key of the page's workspace, of lowercase letters, digits and hyphens other than links, and the page's instance as a lowercase UUID.";
  public static readonly searchArguments: string = "browser.search needs { text }: the words to search for, as text that isn't blank.";
  public static readonly searchTextTooLong: string = "The text is too long to search for.";
  public static readonly profileKeyPattern: RegExp = /^[a-z0-9][a-z0-9-]{0,63}$/u;
  public static readonly maximumSearchLength: number = 500;
  public static readonly maximumSessionLength: number = 256;
  public static readonly maximumAgentNameLength: number = 80;
  public static readonly instancePattern: RegExp = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
  public static readonly typedAddressAnswer: string = "The runtime part's answer to a typed address isn't one.";
  public static readonly pageRecordAnswer: string = "The runtime part's page record isn't one.";
  public static readonly pageClaimAnswer: string = "The runtime part's answer to a page's claim isn't one.";
  public static readonly heldPagesAnswer: string = "The runtime part's answer to the window's open pages isn't one.";
  public static readonly putAwayPagesAnswer: string = "The runtime part's answer to a start without the tabs from last time isn't one.";
  public static readonly appNameAnswer: string = "The runtime part's app name isn't one.";
  public static readonly pageActivitiesAnswer: string = "The runtime part's answer to the pages' activities isn't one.";
  public static readonly pageShares: string = "The runtime part's shared tabs aren't in the expected form.";
  public static readonly siteZooms: string = "The runtime part's zooms of sites aren't in the expected form.";
  public static readonly siteProtocols: readonly string[] = ["http:", "https:"];
  public static readonly listedPages: string = "The runtime part's tabs that keep to the workspace's sites aren't in the expected form.";
  public static readonly pageBlocking: string = "The runtime part's account of what the ad blocker did on a page isn't in the expected form.";
  public static readonly filterLists: string = "The runtime part's state of the filter lists isn't in the expected form.";
  public static readonly searchOpening: string = "The runtime part's answer to a search isn't in the expected form.";
  public static readonly suggestedPhrases: string = "The runtime part's suggested phrases aren't in the expected form.";
  public static readonly typedSites: string = "The runtime part's typed sites aren't in the expected form.";
  public static readonly pageActivityEvent: string = "The runtime part's activity event isn't one.";
  public static readonly answerRootPath: string = "$";
  public static readonly paneUnavailable: string = "The pane has no embedded view, or the host closed it.";
  public static readonly backgroundTabDisposition: string = "background-tab";
  public static readonly redirectLimit: number = 10;
  public static readonly readyPageLimitMilliseconds: number = 5_000;
  public static readonly notReadyInTime: string =
    `A page's view wasn't ready within ${Resources.readyPageLimitMilliseconds / 1_000} s, so it goes to its first address anyway.`;
  // Each page has one view, so the same name does for all of them.
  public static readonly pageSessionKey: string = "page";
  public static readonly removalsNotSettledInTime: string =
    `Whether something the person removed is still kept of a tab wasn't known within ${Resources.readyPageLimitMilliseconds / 1_000} s, so the tab comes back with its address alone.`;
  public static readonly toolbarLabel: string = "Page";
  public static readonly back: string = "Back";
  public static readonly backGlyph: IconName = "arrow_back";
  public static readonly forward: string = "Forward";
  public static readonly forwardGlyph: IconName = "arrow_forward";
  public static readonly reload: string = "Reload";
  public static readonly reloadGlyph: IconName = "refresh";
  public static readonly stop: string = "Stop";
  public static readonly stopGlyph: IconName = "close";
  public static readonly address: string = "Address";
  public static readonly suggestionsLabel: string = "Suggestions";
  public static readonly suggestionsId: string = "nol-browser-suggestions-";
  public static readonly overlayPaneClass: string = "nol-browser-suggestions-pane";
  public static readonly suggestionDelayMilliseconds: number = 200;
  public static readonly maximumSites: number = 4;
  public static readonly addressNote: string = "Go to address";
  public static readonly openTabNote: string = "Open tab";
  public static readonly braveTitle: string = "Brave Search";
  public static readonly notSecure: string = "Not secure";
  public static readonly insecureScheme: string = "http:";
  public static readonly secureScheme: string = "https:";
  public static readonly ownHostPattern: RegExp = /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/u;
  // How long a question about the page has to be in view before its buttons take a press.
  public static readonly questionSettleMilliseconds: number = 500;
  public static readonly allowPermission: string = "Allow";
  public static readonly allowPermissionOnce: string = "Allow once";
  public static readonly blockPermission: string = "Block";
  public static readonly cameraGlyph: IconName = "videocam";
  public static readonly microphoneGlyph: IconName = "mic";
  public static readonly clipboardGlyph: IconName = "content_paste";
  public static readonly sitePermissions: readonly WebViewPermission[] = [WebViewPermission.Camera, WebViewPermission.Microphone, WebViewPermission.ClipboardRead];
  public static readonly sitePermissionNames: Readonly<Record<WebViewPermission, string>> = {
    [WebViewPermission.Camera]: "Camera",
    [WebViewPermission.Microphone]: "Microphone",
    [WebViewPermission.ClipboardRead]: "Read what you copied",
    [WebViewPermission.Autoplay]: "Start sound by itself"
  };
  public static readonly permissionSettings: readonly SelectOption[] = [
    new SelectOption(WebViewPermissionSetting.Ask, "Ask"), new SelectOption(WebViewPermissionSetting.Allow, "Allow"), new SelectOption(WebViewPermissionSetting.Block, "Block")
  ];
  public static readonly keptAsking: string = "“Allow” counts only in a page you open from the address field.";
  public static readonly webSchemes: readonly string[] = ["http:", "https:"];
  public static readonly more: string = "More";
  public static readonly moreGlyph: IconName = "more_horiz";
  public static readonly idListSeparator: string = " ";
  public static readonly backwardSelection: "backward" = "backward";
  public static readonly agentGlyph: IconName = "smart_toy";
  public static readonly agentActing: string = "is using this page";
  public static readonly agentAsking: string = "is waiting for your answer";
  public static readonly unnamedAgent: string = "A teammate";
  public static readonly unnamedSharer: string = "a teammate";
  public static readonly takeOver: string = "Take over";
  public static readonly stopAgent: string = "Stop teammate";
  public static readonly stopFailure: string = "Couldn't stop sharing. This tab is still shared. Try again.";
  public static readonly stopSharing: string = "Stop sharing";
  public static readonly sharedWith: string = "Shared with";
  public static readonly markAsking: string = "waiting for your answer";
  public static readonly markActions: Readonly<Record<PageAction, string>> = {
    [PageAction.Navigating]: "navigating", [PageAction.Reading]: "reading", [PageAction.Clicking]: "clicking", [PageAction.Typing]: "typing",
    [PageAction.PressingKey]: "pressing a key", [PageAction.Waiting]: "waiting"
  };
  public static readonly secureGlyph: IconName = "lock";
  public static readonly insecureGlyph: IconName = "no_encryption";
  public static readonly copyGlyph: IconName = "content_copy";
  public static readonly editGlyph: IconName = "edit";
  public static readonly narrowToolbarWidth: number = 16;
  public static readonly movableButtons: number = 2;
  public static readonly widthTolerance: number = 0.5;
  public static readonly minimumFieldWidth: number = 2.5;
  public static readonly securityGap: number = 0.25;
  public static readonly externalGlyph: IconName = "open_in_new";
  public static readonly clearGlyph: IconName = "delete_sweep";
  public static readonly clearBrowsingData: string = "Clear browsing data…";
  public static readonly clearDataTitle: string = "Clear browsing data";
  public static readonly clearingNames: Readonly<Record<ClearingChoice, string>> = {
    [ClearingChoice.History]: "History", [ClearingChoice.SiteData]: "Cookies and sign-ins", [ClearingChoice.SavedFiles]: "Saved pictures and files",
    [ClearingChoice.Answers]: "Your answers to sites"
  };
  public static readonly clearingSites: string = "sites";
  public static readonly clearingOwnSites: string = "the sites in your own tabs";
  public static readonly clearingWorkspaceSites: string = "the sites opened in this workspace";
  public static readonly usualClearing: readonly ClearingChoice[] = [ClearingChoice.History, ClearingChoice.SiteData];
  public static readonly historyRange: string = "Time";
  public static readonly historyRanges: readonly SelectOption[] = [
    new SelectOption(HistoryRange.Hour, "Last hour"), new SelectOption(HistoryRange.Day, "Last day"), new SelectOption(HistoryRange.Week, "Last week"), new SelectOption(HistoryRange.All, "All time")
  ];
  public static readonly historyRangeMilliseconds: Readonly<Record<HistoryRange, number | null>> = {
    [HistoryRange.Hour]: 3_600_000, [HistoryRange.Day]: 86_400_000, [HistoryRange.Week]: 604_800_000, [HistoryRange.All]: null
  };
  public static readonly keptWhenClearing: string = "Your bookmarks and downloaded files stay.";
  public static readonly keptWhenClearingWorkspace: string = "Your history, bookmarks and downloaded files stay.";
  public static readonly clearData: string = "Clear";
  public static readonly cancel: string = "Cancel";
  public static readonly openApp: string = "Open";
  public static readonly clearDataInitialFocus: string = ".nol-browser-clear-data-cancel";
  public static readonly copyAddress: string = "Copy address";
  public static readonly editAddress: string = "Edit address";
  public static readonly addressCopied: string = "Address copied.";
  public static readonly addressNotCopied: string = "The address wasn't copied.";
  public static readonly allowSite: string = "Allow";
  public static readonly openExternal: string = "Open in external browser";
  public static readonly zoom: string = "Zoom";
  public static readonly zoomGlyph: IconName = "zoom_in";
  public static readonly zoomIn: string = "Zoom in";
  public static readonly zoomInGlyph: IconName = "add";
  public static readonly zoomOut: string = "Zoom out";
  public static readonly zoomOutGlyph: IconName = "remove";
  public static readonly resetZoomGlyph: IconName = "fit_screen";
  public static readonly zoomKeys: Readonly<Record<ZoomStep, KeyShortcut>> = {
    [ZoomStep.In]: new KeyShortcut("Ctrl+=", "⌘="), [ZoomStep.Out]: new KeyShortcut("Ctrl+-", "⌘-"), [ZoomStep.Reset]: new KeyShortcut("Ctrl+0", "⌘0")
  };
  public static readonly leastZoom: number = 0.25;
  public static readonly greatestZoom: number = 5;
  public static readonly resetZoom: string = "Reset";
  public static readonly zoomPanelId: string = "nol-browser-zoom-";
  public static readonly zoomPanelMilliseconds: number = 2_000;
  public static readonly zoomPauseMilliseconds: number = 500;
  public static readonly zoomWheelPauseMilliseconds: number = 55;
  public static readonly zoomWheelDistance: number = 100;
  public static readonly findOnPage: string = "Find on page";
  public static readonly findGlyph: IconName = "find_in_page";
  public static readonly findFieldGlyph: IconName = "search";
  public static readonly findKeys: KeyShortcut = new KeyShortcut("Ctrl+F", "⌘F");
  public static readonly developerTools: string = "Developer tools";
  public static readonly developerToolsGlyph: IconName = "code";
  public static readonly developerToolsKeys: KeyShortcut = new KeyShortcut("F12", "⌥⌘I");
  public static readonly findBarLabel: string = "Find on page";
  public static readonly findField: string = "Find";
  public static readonly previousMatch: string = "Previous match";
  public static readonly previousMatchGlyph: IconName = "keyboard_arrow_up";
  public static readonly nextMatch: string = "Next match";
  public static readonly nextMatchGlyph: IconName = "keyboard_arrow_down";
  public static readonly closeFind: string = "Close find";
  public static readonly closeGlyph: IconName = "close";
  public static readonly closeNotice: string = "Close";
  public static readonly downloads: string = "Downloads";
  public static readonly downloadsGlyph: IconName = "download";
  public static readonly closeDownloads: string = "Close downloads";
  public static readonly clearDownloads: string = "Clear the list";
  public static readonly clearDownloadsGlyph: IconName = "clear_all";
  public static readonly allowDownload: string = "Download";
  public static readonly cancelDownload: string = "Cancel";
  public static readonly pauseDownload: string = "Pause";
  public static readonly resumeDownload: string = "Resume";
  public static readonly openDownload: string = "Open";
  public static readonly showInFolder: string = "Show in folder";
  public static readonly openDownloadPage: string = "Open page again";
  public static readonly pauseGlyph: IconName = "pause";
  public static readonly resumeGlyph: IconName = "play_arrow";
  public static readonly openDownloadGlyph: IconName = "open_in_new";
  public static readonly showInFolderGlyph: IconName = "folder_open";
  public static readonly interruptedDownload: string = "The download was interrupted.";
  public static readonly unnamedDownload: string = "Unnamed file";
  public static readonly downloadNotOpened: string = "This file can't be opened from here. Show it in its folder instead.";
  public static readonly downloadNotShown: string = "The file couldn't be shown. It may have been moved or deleted.";
  public static readonly shownNameEnd: number = 12;
  public static readonly downloadQuestionPauseMilliseconds: number = 500;
  public static readonly downloadGlyphs: Readonly<Record<WebViewDownloadState, IconName>> = {
    [WebViewDownloadState.Waiting]: "help",
    [WebViewDownloadState.Progressing]: "download",
    [WebViewDownloadState.Paused]: "pause_circle",
    [WebViewDownloadState.Completed]: "check_circle",
    [WebViewDownloadState.Cancelled]: "cancel",
    [WebViewDownloadState.Failed]: "error"
  };
  private static readonly diskFull: string = "The disk is full.";
  private static readonly downloadNotSaved: string = "The file couldn't be saved in its folder.";
  private static readonly downloadNotMoved: string = "The file couldn't be moved into its folder.";
  private static readonly downloadStopped: string = "The download stopped.";
  private static readonly takeOverToDownload: string = "Take over the tab to download here.";
  private static readonly byteStep: number = 1000;
  private static readonly byteUnits: readonly string[] = ["bytes", "KB", "MB", "GB", "TB"];
  public static readonly noMatches: string = "No matches";
  public static readonly findTimedOut: string = "The search took too long";
  public static readonly findEnded: string = "The search stopped";
  public static readonly findBarId: string = "nol-browser-find-";
  public static readonly findGroup: string = "-find";
  public static readonly findCountId: string = "-count";
  public static readonly loadStarted: string = "Loading the page.";
  public static readonly loadStopped: string = "Stopped loading the page.";
  public static readonly loadGroup: string = "-load";
  public static readonly securityId: string = "nol-browser-toolbar-security-";
  public static readonly newTab: string = "New tab";
  public static readonly reloadKey: string = "reload";
  public static readonly newPageKey: string = "newPage";
  public static readonly focusAddressKey: string = "focusAddress";
  public static readonly findKey: string = "find";
  public static readonly stopKey: string = "stop";
  public static readonly reloadChord: string = "Mod+R";
  public static readonly reloadFunctionKey: string = "F5";
  public static readonly newPageChord: string = "Mod+T";
  public static readonly reopenKey: string = "reopen";
  public static readonly resetZoomKey: string = "resetZoom";
  public static readonly resetZoomChord: string = "Mod+0";
  public static readonly developerToolsKey: string = "developerTools";
  public static readonly developerToolsFunctionKey: string = "F12";
  public static readonly developerToolsChord: string = "Mod+Shift+I";
  public static readonly developerToolsMacChord: string = "Mod+Alt+I";
  public static readonly reopenChord: string = "Mod+Shift+T";
  public static readonly focusAddressChord: string = "Mod+L";
  public static readonly findChord: string = "Mod+F";
  public static readonly enterKey: string = "Enter";
  public static readonly escapeKey: string = "Escape";
  public static readonly downKey: string = "ArrowDown";
  public static readonly leftKey: string = "ArrowLeft";
  public static readonly spaceKey: string = " ";
  public static readonly renameKey: string = "F2";
  public static readonly upKey: string = "ArrowUp";
  public static readonly rightKey: string = "ArrowRight";
  public static readonly tabKey: string = "Tab";
  public static readonly macPlatformPrefix: string = "Mac";
  public static readonly windowsPlatformPrefix: string = "Win";
  public static readonly macPlatform: string = "darwin";
  public static readonly windowsPlatform: string = "win32";
  public static readonly linuxPlatform: string = "linux";
  public static readonly pageId: string = "nol-browser-page-";
  public static readonly elsewherePage: PageStateText = new PageStateText("tab", "This page moved to another window",
    "A page shows in one window at a time. Open it again from where you found it to show it here, or close this tab.");
  public static readonly pageStateActions: Readonly<Record<PageStateAction, string>> = {
    [PageStateAction.ChooseFile]: "Choose file…",
    [PageStateAction.TryAgain]: "Try again", [PageStateAction.CopyAddress]: "Copy address", [PageStateAction.Back]: "Back", [PageStateAction.Reload]: "Reload",
    [PageStateAction.Close]: "Close", [PageStateAction.AllowSite]: "Allow this site for the workspace", [PageStateAction.NotNow]: "Not now"
  };
  public static readonly refusedRequestNames: Readonly<Partial<Record<RefusedRequest, string>>> = {
    [RefusedRequest.Download]: "download",
    [RefusedRequest.NewWindow]: "newWindow",
    [RefusedRequest.Permission]: "permission",
    [RefusedRequest.FileChooser]: "fileChooser",
    [RefusedRequest.DroppedFolder]: "droppedFolder",
    [RefusedRequest.FolderWithoutSite]: "folderWithoutSite",
    [RefusedRequest.Authentication]: "authentication",
    [RefusedRequest.Certificate]: "certificate",
    [RefusedRequest.NestedView]: "nestedView",
    [RefusedRequest.SystemPermission]: "systemPermission",
    [RefusedRequest.AppMissing]: "appMissing"
  };
  public static readonly refusedRequestGlyphs: Readonly<Record<RefusedRequest, string>> = {
    [RefusedRequest.Download]: "download",
    [RefusedRequest.NewWindow]: "tab",
    [RefusedRequest.Permission]: "location_off",
    [RefusedRequest.FileChooser]: "upload_file",
    [RefusedRequest.DroppedFolder]: "folder_off",
    [RefusedRequest.FolderWithoutSite]: "folder_off",
    [RefusedRequest.Authentication]: "key_off",
    [RefusedRequest.Certificate]: "gpp_bad",
    [RefusedRequest.NestedView]: "web_asset_off",
    [RefusedRequest.PopupSite]: "block",
    [RefusedRequest.PopupSites]: "block",
    [RefusedRequest.UnblockedSites]: "shield",
    [RefusedRequest.TrackingSites]: "shield",
    [RefusedRequest.SitePermissions]: "shield",
    [RefusedRequest.SystemPermission]: "videocam_off",
    [RefusedRequest.AppMissing]: "open_in_new_off"
  };
  public static readonly settingRequests: readonly RefusedRequest[] = [RefusedRequest.PopupSites, RefusedRequest.UnblockedSites, RefusedRequest.TrackingSites, RefusedRequest.SitePermissions,
    RefusedRequest.SystemPermission, RefusedRequest.AppMissing];
  public static readonly fileRequests: readonly RefusedRequest[] = [RefusedRequest.FileChooser, RefusedRequest.DroppedFolder, RefusedRequest.FolderWithoutSite];
  public static readonly closableRequests: readonly RefusedRequest[] = [...Resources.fileRequests, RefusedRequest.PopupSite, RefusedRequest.AppMissing];
  public static readonly refusedAddressGlyph: IconName = "error";
  public static readonly pdfGlyph: IconName = "picture_as_pdf";
  public static readonly pdfWaiting: string = "This page is a PDF. You can see it once the agent stops using this tab.";
  public static readonly pdfReady: string = "This page is a PDF.";
  public static readonly showPdf: string = "Show it";
  public static readonly popupBlocked: string = "Pop-up blocked";
  public static readonly popupBlockedGlyph: IconName = "open_in_new_off";
  public static readonly openPopup: string = "Open the pop-up";
  public static readonly openPopupGlyph: IconName = "open_in_new";
  public static readonly allowPopupsGlyph: IconName = "check_circle";
  public static readonly allowPopupsDescription: string = "Adds the site to Allow pop-ups in Settings, and opens this one";
  public static readonly openerGlyph: IconName = "subdirectory_arrow_right";
  public static readonly pageErrorGlyph: IconName = "error";
  public static readonly pageBlockedGlyph: IconName = "block";
  // A page's tab shows its favicon, which Noldova Desktop draws only from a data:image URL, with the web's glyph in its place while it has none.
  public static readonly pageImageGlyph: IconName = "public";
  public static readonly siteSeparator: string = " · ";
  // How the part after `#` starts where a site uses it as its path.
  public static readonly routePrefixes: readonly string[] = ["#/", "#!"];
  // No letter or digit stands before it.
  public static readonly wordStart: string = "(?<![\\p{L}\\p{N}])";
  public static readonly pageImagePattern: RegExp = /^data:image\/[a-z0-9.+-]+(;[^,]*)?,/i;
  public static readonly thisBrowser: string = "this browser";
  public static readonly thisBrowserStart: string = "This browser";
  public static readonly noticeId: string = "-notice";
  public static readonly stateHeadingId: string = "-state-heading";
  // What the page area shows while it has no page.
  public static readonly pageStateSelector: string = "nol-browser-page-state, nol-browser-new-page";
  public static readonly agentBarSelector: string = "nol-browser-agent-bar";
  public static readonly findBarSelector: string = "nol-browser-find-bar";
  public static readonly inputSelector: string = "input";
  // A page in another state shows no document of its own to find on, or no view at all.
  public static readonly findableStates: readonly PaneState[] = [PaneState.Loading, PaneState.Loaded];
  public static readonly pageSelector: string = ".nol-browser-page";
  public static readonly pageInstanceAttribute: string = "data-instance";
  public static readonly schemePattern: RegExp = /^[a-z][a-z\d+.-]*$/iu;
  public static readonly portPattern: RegExp = /^\d/u;
  public static readonly spacePattern: RegExp = /\s/u;
  public static readonly webSchemeNames: readonly string[] = ["http", "https"];
  public static readonly schemeEnd: string = ":";
  public static readonly defaultScheme: string = "https://";
  public static readonly localScheme: string = "http://";
  public static readonly typedSchemes: readonly string[] = [Resources.localScheme, Resources.defaultScheme];
  public static readonly trailingDotsPattern: RegExp = /\.+$/u;
  public static readonly httpAddressKinds: readonly AddressKind[] = [AddressKind.Loopback, AddressKind.Private];
  public static readonly networkNameSuffix: string = ".local";
  public static readonly localName: string = "localhost";
  public static readonly webViewSelector: string = "webview";
  public static readonly requestField: string = "request";
  public static readonly boxRequest: string = "box";
  public static readonly localAddressKinds: readonly AddressKind[] = [AddressKind.Loopback, AddressKind.Private, AddressKind.LinkLocal];
  // The addresses that mean every address of this computer, which local servers print as their own.
  public static readonly anyAddresses: readonly string[] = ["0.0.0.0", "[::]"];
  public static readonly refusedSchemeNames: readonly string[] = ["about", "blob", "data", "file", "javascript", "mailto", "view-source"];
  // What a page or the engine itself loads. A link of any other scheme is another app's.
  public static readonly pageSchemeNames: readonly string[] = ["about", "blob", "chrome", "chrome-error", "data", "devtools", "file", "filesystem", "ftp", "http", "https", "javascript",
    "view-source", "ws", "wss"];
  // The schemes written with a name, a number or a host after the colon and an "@" in it, which would otherwise read as a user name and a password.
  public static readonly accountSchemeNames: readonly string[] = ["acct", "callto", "facetime", "sip", "sips", "skype", "sms", "ssh", "tel", "xmpp"];
  public static readonly pathStart: string = "/";
  public static readonly webAddressPattern: RegExp = /^https?:/iu;
  public static readonly hostEndPattern: RegExp = /[:/]/u;
  public static readonly addressMarkPattern: RegExp = /[.:/\\]/u;
  public static readonly shortNumberPattern: RegExp = /^\d+(\.\d+){0,2}$/u;
  public static readonly numberHostPattern: RegExp = /^[\d.]+$/u;
  public static readonly userPattern: RegExp = /^[^\s/@]*:[^/@]*@\S/u;
  // The input events that say the person typed, by a key or the end of an input method's composition; `delete` starts every one that removes text.
  public static readonly typedInputs: readonly string[] = ["insertText", "insertCompositionText", "insertFromComposition"];
  public static readonly deletedInput: string = "delete";
  public static readonly hostLabelSeparator: string = ".";
  public static readonly ipv6Opening: string = "[";
  private static readonly unreachableFailure: string = "ERR_ADDRESS_UNREACHABLE";
  private static readonly loadFailures: ReadonlyMap<string, string> = new Map<string, string>([
    ["ERR_NAME_NOT_RESOLVED", "The server couldn't be found (DNS)."],
    ["ERR_CONNECTION_REFUSED", "The server refused the connection."],
    ["ERR_CONNECTION_TIMED_OUT", "The server took too long to answer."],
    ["ERR_TIMED_OUT", "The server took too long to answer."],
    ["ERR_INTERNET_DISCONNECTED", "This computer isn't connected to the internet."],
    [Resources.unreachableFailure, "The server's address can't be reached from this network."]
  ]);
  public static readonly startPageLogin: string = "The start page can't hold a user name or password.";
  public static readonly localStartPage: string = "The start page can be on this computer or its network only once Settings names its site, under Sites on this computer or network.";
  public static readonly externalLinkFailure: string = "Browser couldn’t open the link from another program.";

  private static readonly refusedAddresses: Readonly<Record<AddressRefusal, (browser: string, site: string) => string>> = {
    [AddressRefusal.NotAnAddress]: () => "Type a web address, such as example.com.",
    [AddressRefusal.NotWeb]: t => `${t} opens only addresses that start with http: or https:.`,
    [AddressRefusal.TooLong]: () => "This address is too long to open.",
    [AddressRefusal.Credentials]: t => `${t} doesn't open addresses with a user name or password.`,
    [AddressRefusal.Local]: t => `${t} opens an address on this computer or its network only once Settings names its site, under Sites on this computer or network.`,
    [AddressRefusal.AppPort]: (browser, t) => `${browser} can't open ${t}: it uses this port itself.`,
    [AddressRefusal.NeverAllowed]: t => `${t} never opens this address.`,
    [AddressRefusal.Failed]: t => `${t} couldn't open this address. Try again.`,
    [AddressRefusal.ExternalLinkFailed]: () => Resources.externalLinkFailure,
    [AddressRefusal.SearchFailed]: t => `${t} couldn't start the search. Try again.`,
    [AddressRefusal.SearchTooLong]: () => "This text is too long to search for."
  };
  private static readonly refusedRequests: Readonly<Record<Exclude<RefusedRequest, typeof RefusedRequest.PopupSite>, (browser: string) => string>> = {
    [RefusedRequest.Download]: () => "This page can't download files here.",
    [RefusedRequest.NewWindow]: t => `This page asked for a new window, and ${t} didn't open it.`,
    [RefusedRequest.Permission]: () => "This page asked for something it can't use here.",
    [RefusedRequest.FileChooser]: () => "This page didn't get the file. Only you can add files, and not while an agent uses this tab.",
    [RefusedRequest.DroppedFolder]: () => "You can't drop a folder on a page yet. Use the page's own button to choose it.",
    [RefusedRequest.FolderWithoutSite]: () => "This page didn't get the folder. The part that asked for it doesn't say which website it belongs to.",
    [RefusedRequest.Authentication]: t => `Sign-in dialogs aren't available in ${t} yet.`,
    [RefusedRequest.Certificate]: t => `This page's certificate wasn't accepted, so ${t} didn't open it.`,
    [RefusedRequest.NestedView]: t => `Pages shown inside other pages aren't available in ${t} yet.`,
    [RefusedRequest.PopupSites]: t => `Settings didn't add this site to Allow pop-ups, so ${t} still blocks its pop-ups.`,
    [RefusedRequest.UnblockedSites]: () => "Settings didn't save whether ads are blocked on this site, so nothing changed.",
    [RefusedRequest.TrackingSites]: () => "Settings didn't save whether cross-site tracking is stopped on this site, so nothing changed.",
    [RefusedRequest.SitePermissions]: () => "Your choice for this site wasn't saved, so nothing changed.",
    [RefusedRequest.SystemPermission]: () => "This computer's privacy settings don't let this app use the camera or microphone. You can change that there.",
    [RefusedRequest.AppMissing]: () => "No app opened this link."
  };

  public static formatSearchFor(words: string): string {
    const letters: readonly string[] = [...words];
    const shown: string = letters.length > Resources.searchForLength ? `${letters.slice(0, Resources.searchForLength).join("").trimEnd()}…` : words;
    return `Search the web for “${shown}”`;
  }

  // The pane names the module by this wherever it speaks of it, or as this browser while the app's name is unknown.
  public static formatBrowserName(appName: string, isBrowserApp: boolean): string {
    return isBrowserApp ? appName : `${appName}'s browser`;
  }

  public static formatBrowser(browserName: string | null): string {
    return browserName ?? Resources.thisBrowser;
  }

  public static formatPagesInactive(browserName: string | null): string {
    return `${Resources.formatBrowserStart(browserName)} can't show a page here, since its window part isn't active.`;
  }

  public static formatBrowserStart(browserName: string | null): string {
    return browserName ?? Resources.thisBrowserStart;
  }

  public static formatForgottenPage(browserName: string | null): PageStateText {
    return new PageStateText("history", "This page can't open again",
      `${Resources.formatBrowserStart(browserName)} no longer knows where it belonged. Close it, and open the page again from where you found it.`);
  }

  public static formatRefusedAddress(refusal: AddressRefusal, browserName: string | null, site: string | null = null): string {
    return Resources.refusedAddresses[refusal](Resources.formatBrowserStart(browserName), `${site}`);
  }

  // An address on this computer or its network, as its host tells; a name that leads there is known only once it is looked up.
  public static isLocalAddress(address: string): boolean {
    const kind: AddressKind | null = Resources.kindOfWeb(address);
    return !Object.isNull(kind) && kind !== AddressKind.Public;
  }

  // Noldova Desktop also refuses a page's address with a username or password, or past the address limit, in every tab.
  public static refusalCauseOf(address: string, keepsToList: boolean): RefusalCause {
    const parsed: URL | null = URL.parse(address);
    if (parsed === null || address.length > AddressLimits.maximumUrlLength || parsed.username !== "" || parsed.password !== "")
      return RefusalCause.Address;
    return keepsToList ? RefusalCause.Sites : RefusalCause.Name;
  }

  // The agent is the one a tab is shared with while the tab keeps to the workspace's sites because of it, or null. An app that is a browser
  // itself shows its person no workspace, so a refusal there doesn't name one. The app's own name is the one macOS lists it by.
  public static formatPageStateText(status: PaneStatus, browserName: string | null, agentName: string | null = null, isBrowserApp: boolean = false,
    appName: string | null = null, platform: string | null = null): PageStateText {
    const browser: string = Resources.formatBrowserStart(browserName);
    switch (status.state) {
      case PaneState.Empty:
        return new PageStateText("travel_explore", Resources.emptyPageHint, null);
      case PaneState.Failed: {
        const address = URL.parse(status.url);
        if (address?.protocol === Resources.fileProtocol) {
          if (status.failureReason === Resources.closedFile)
            return new PageStateText("file_open", Resources.displayAddress(status.url, false) || "This file",
              status.canGoBack || status.canGoForward ? "Choose the file again to open it in a new tab." : "Choose the file again to open it here.");
          return new PageStateText("file_open", "Can't open this file", `${Resources.displayAddress(status.url, false)} — The file is missing or can't be read.`);
        }
        const reason: string = `${status.failureReason}`;
        if (platform === Resources.macPlatform && !Object.isNull(appName) && Resources.isUnreachableDevice(status.url, reason))
          return new PageStateText("cloud_off", `Can't reach ${Resources.hostOf(status.url)}`, Resources.formatLocalNetworkHint(appName));
        const why: string = Resources.loadFailures.get(reason) ?? `The page didn't load (${reason}).`;
        return new PageStateText("cloud_off", `Can't reach ${Resources.hostOf(status.url)}`, `The address may be mistyped, or the site is down. ${why}`);
      }
      case PaneState.Refused: {
        if (status.refusedAddress === TypedAddressRefusal.Credentials || status.refusedAddress === TypedAddressRefusal.TooLong)
          return new PageStateText("block", `${browser} doesn't open this address`, "Edit the address in the field to open its site.");
        if (status.refusalCause === RefusalCause.AppPort)
          return new PageStateText("block", `${browser} can't open ${status.refusedOrigin}`, "The app uses this port itself.");
        const isPublic: boolean = Object.isNull(status.refusedAddress) && !Object.isNull(status.refusedOrigin) && Resources.isPublicWebOrigin(status.refusedOrigin);
        if (isPublic && status.refusalCause === RefusalCause.Sites && isBrowserApp)
          return new PageStateText("block", `${browser} didn't open ${status.refusedOrigin}`, "Type its address in the address field to open it.");
        if (isPublic && status.refusalCause === RefusalCause.Sites)
          return new PageStateText("block", `This workspace doesn't allow ${status.refusedOrigin}`,
            Object.isNull(agentName) ? "This address isn't among the sites this workspace allows. Type it in the address field to open it."
              : `This tab is shared with ${Resources.formatSharedName(agentName)}, so it opens only the sites this workspace allows. Take over to open any site.`);
        return new PageStateText("block", status.refusedOrigin === Resources.opaqueOrigin ? `${browser} doesn't open this page` : `${browser} doesn't open ${status.refusedOrigin}`,
          isPublic && status.refusalCause === RefusalCause.Name ? "The site's name wasn't found, or it leads to this computer or its network."
            : `Its address isn't one ${Resources.formatBrowser(browserName)} opens.`);
      }
      case PaneState.Crashed:
        return new PageStateText("sentiment_dissatisfied", "This page stopped working", "Its content process ended. Reload to open it again; anything typed into it is lost.");
      default:
        return new PageStateText("web_asset_off", `${browser} can't show pages here`, null);
    }
  }

  private static readFileName(name: string): string {
    try {
      return decodeURIComponent(name);
    }
    catch {
      return name;
    }
  }

  public static hostOf(url: string): string {
    return URL.canParse(url) && !String.isNullOrEmpty(new URL(url).host) ? new URL(url).host : url;
  }

  public static formatAgentName(agentName: string): string {
    return String.isNullOrEmpty(agentName.trim()) ? Resources.unnamedAgent : agentName;
  }

  public static formatAgentMessage(name: string, phrase: string): string {
    return `${name} ${phrase}`;
  }

  public static formatAgentPages(name: string, count: number): string {
    return `${name} · ${count} ${count === 1 ? "page" : "pages"} open`;
  }

  public static formatRefusalText(refused: RefusedPage): PageStateText {
    return new PageStateText("block", `${Resources.formatAgentName(refused.agentName)} can't open ${Resources.hostOf(refused.url)}`,
      `This address isn't among the sites this workspace allows. ${Resources.formatAgentName(refused.agentName)} asked to open it; you can allow it, or type it yourself to open it.`);
  }

  public static formatMarkGlyph(action: PageAction): string {
    return action === PageAction.Typing ? "keyboard" : "ads_click";
  }

  public static formatMarkTag(activity: PageActivity): string {
    return `${Resources.formatAgentName(activity.agentName)} · ${activity.state === PageActivityState.Asking ? Resources.markAsking : Resources.markActions[activity.action]}`;
  }

  public static formatRingStart(pixels: number): string {
    return `max(0px, calc(${pixels}px - var(--nol-browser-mark-ring-offset)))`;
  }

  public static formatRingLength(start: number, length: number): string {
    return `calc(${length}px + 2 * var(--nol-browser-mark-ring-offset) - max(0px, var(--nol-browser-mark-ring-offset) - ${start}px))`;
  }

  // The tag starts no later than its least width before the right edge, so the edge never cuts its glyph. The step term leaves a tag under an element past the edge at its place.
  public static formatTagStart(pixels: number): string {
    const place: string = `${pixels}px - var(--nol-browser-mark-tag-offset)`;
    return `max(0px, min(${place}, max(100% - var(--nol-browser-mark-tag-least), (${pixels}px - 100%) * 100000)))`;
  }

  // The space from the tag's start to the page's right edge, so a tag near that edge is cut with its ellipsis rather than by the edge.
  public static formatTagSpace(pixels: number): string {
    return `calc(100% - ${Resources.formatTagStart(pixels)})`;
  }

  public static formatTagTop(pixels: number): string {
    return `calc(${pixels}px + var(--nol-browser-mark-tag-gap))`;
  }

  public static formatPointerStart(pixels: number): string {
    return `calc(${pixels}px - var(--nol-browser-pointer-offset))`;
  }

  public static displayAddress(url: string, includeSection: boolean = true): string {
    const address = URL.parse(url);
    if (address?.protocol !== Resources.fileProtocol)
      return url;
    const name = Resources.readFileName(address.pathname.slice(address.pathname.lastIndexOf("/") + 1)).replace(/[\p{Cc}\p{Bidi_Control}]/gu, "");
    const letters = [...name];
    const label = letters.length <= 100 ? name : letters.slice(0, 80).join("") + "…" + letters.slice(-19).join("");
    return includeSection ? label + address.hash : label;
  }

  public static formatTabTitle(url: string): string {
    return String.isNullOrEmpty(url) ? Resources.newTab : Resources.displayAddress(url);
  }

  public static formatZoom(factor: number): string {
    return `${String(Math.round(factor * 100))}%`;
  }

  public static formatResetZoom(factor: number): string {
    return `Reset to ${Resources.formatZoom(factor)}`;
  }

  public static formatZoomed(factor: number): string {
    return `Zoom ${Resources.formatZoom(factor)}.`;
  }

  public static formatMatches(active: number, matches: number): string {
    return matches === 0 ? Resources.noMatches : `${String(active)} of ${String(matches)}`;
  }

  public static formatLinkRefused(reason: TypedAddressRefusal): string {
    return `The runtime part refused the link's address (${reason}), so it opens in the system's browser.`;
  }

  public static formatPageInAnotherWindow(instance: string): string {
    return `The page ${instance} is open in another window.`;
  }

  public static formatPageOnOtherWorkspace(instance: string): string {
    return `The page ${instance} is open on another workspace.`;
  }

  public static formatPopupBlocked(host: string): string {
    return `${host} tried to open a pop-up, which was blocked. The address bar's Pop-up blocked can open it.`;
  }

  public static formatAllowPopups(host: string): string {
    return `Always allow pop-ups from ${host}`;
  }

  public static formatPopupsNotAllowed(error: unknown): string {
    return `The site wasn't added to the sites allowed to open pop-ups: ${Resources.kindOf(error)}.`;
  }

  // Allow adds only a public site. An app that is a browser itself shows its person no workspace.
  public static formatRefusedPopupSite(origin: string, browserName: string | null, isBrowserApp: boolean): string {
    if (origin === Resources.opaqueOrigin)
      return `A pop-up was closed because it went to a page ${Resources.formatBrowser(browserName)} doesn't open.`;
    const closed: string = `A pop-up was closed because it went to ${origin}.`;
    if (Resources.isPublicWebOrigin(origin))
      return `${closed} This ${isBrowserApp ? "tab" : "workspace"} doesn't allow that site yet. Allow it, then open the pop-up again.`;
    return `${closed} ${isBrowserApp ? Resources.refusedAddresses[AddressRefusal.NeverAllowed](Resources.formatBrowserStart(browserName), origin)
      : `${Resources.formatBrowserStart(browserName)} doesn't open that address.`}`;
  }

  // A tab an agent acted in downloads nothing until the person takes it over, their own press included.
  public static formatRefusedRequest(request: Exclude<RefusedRequest, typeof RefusedRequest.PopupSite>, browserName: string | null, isHeld: boolean = false): string {
    return isHeld && request === RefusedRequest.Download ? Resources.takeOverToDownload : Resources.refusedRequests[request](Resources.formatBrowser(browserName));
  }

  public static formatSearch(words: string, opensTab: boolean): string {
    return `Search for “${words}”${opensTab ? " in a new tab" : ""}`;
  }

  public static formatPhraseNote(engine: string, opensTab: boolean): string {
    return `Search with ${engine}${opensTab ? ", in a new tab" : ""}`;
  }

  // A page without a title of its own may have its address for one.
  public static hasTitle(url: URL, title: string): boolean {
    return !String.isNullOrWhitespace(title) && title !== url.href;
  }

  // The host comes first, since a page chooses its own title.
  public static formatSite(url: URL, title: string): string {
    const place: string = `${url.host}${url.pathname === Resources.pathStart ? "" : url.pathname}`;
    return Resources.hasTitle(url, title) ? `${url.host}${Resources.siteSeparator}${title}` : place;
  }

  // These name only the kind of failure, so no log holds what the person typed.
  public static formatPhrasesNotRead(error: unknown): string {
    return `The search engine's suggestions weren't read: ${Resources.kindOf(error)}.`;
  }

  public static formatTypedSitesNotRead(error: unknown): string {
    return `The sites the person typed weren't read, so the address field completes none: ${Resources.kindOf(error)}.`;
  }

  public static formatVisitsNotRead(error: unknown): string {
    return `The history's pages for the address field weren't read: ${Resources.kindOf(error)}.`;
  }

  public static formatHistoryNotRead(error: unknown): string {
    return `The history wasn't read: ${Resources.kindOf(error)}.`;
  }

  public static formatNothingFound(words: string): string {
    return `No page in the history holds “${words}”.`;
  }

  public static formatTabCount(count: number): string {
    return count === 1 ? "1 tab" : `${count} tabs`;
  }

  public static formatDeleteGroup(name: string): string {
    return `Delete the group ${name}`;
  }

  public static formatOpenGroup(name: string): string {
    return `Open all tabs of the group ${name}`;
  }

  public static formatRestoreGroup(name: string): string {
    return `Undo: bring the group ${name} back`;
  }

  public static formatDeletedGroup(name: string): string {
    return `${name} deleted`;
  }

  public static formatGroupLabel(name: string, count: number): string {
    return `${name}, ${Resources.formatTabCount(count)}`;
  }

  public static formatFoundGroups(found: number, all: number): string {
    return `${found} of ${all}`;
  }

  public static halfOf(count: number): number {
    return Math.ceil(count / 2);
  }

  // Today, Yesterday, the weekday of the last week, or the day.
  public static formatClosedDay(at: number): string {
    const days: number = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / Resources.millisecondsADay);
    if (days <= 0)
      return Resources.today;
    if (days === 1)
      return Resources.yesterday;
    return new Intl.DateTimeFormat("en", days < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }).format(at);
  }

  public static formatClosedGroupsNotRead(error: unknown): string {
    return `The closed groups weren't read: ${Resources.kindOf(error)}.`;
  }

  public static formatGroupNotKept(error: unknown): string {
    return `A closed group wasn't kept or finished: ${Resources.kindOf(error)}.`;
  }

  public static formatClosedPagesNotRead(error: unknown): string {
    return `The closed tabs weren't read: ${Resources.kindOf(error)}.`;
  }

  public static formatBookmarksNotRead(error: unknown): string {
    return `The bookmarks weren't read: ${Resources.kindOf(error)}.`;
  }

  public static formatNoBookmarkFound(words: string): string {
    return `No bookmark holds “${words}”.`;
  }

  public static formatBookmarkRowSelector(id: number): string {
    return `[data-bookmark="${id}"]`;
  }

  public static formatBookmarkActions(name: string): string {
    return `Actions for ${name}`;
  }

  public static formatBookmarkMoved(folder: string): string {
    return `Moved to ${folder}.`;
  }

  public static formatOpenAllTitle(count: number): string {
    return `Open ${count} tabs?`;
  }

  public static formatOpenAllDetail(name: string): string {
    return `Every page in “${name}” opens in a tab of its own.`;
  }

  // For a folder with something in it: how many bookmarks and how many folders lie in it, at any depth.
  public static formatRemoveFolderDetail(name: string, pages: number, folders: number): string {
    const inside: readonly string[] = [...Resources.formatCounted(pages, "bookmark"), ...Resources.formatCounted(folders, "folder")];
    return `“${name}” and ${inside.join(" and ")} in it are removed.`;
  }

  public static formatRemoveSite(host: string): string {
    return `Remove everything from ${host}`;
  }

  public static formatRemoveVisit(title: string): string {
    return `Remove ${title} from history`;
  }

  public static formatHistoryRowSelector(id: number): string {
    return `[data-visit="${id}"]`;
  }

  public static formatTooltipAddress(url: string): string {
    return url.length > Resources.longestTooltipAddress ? `${url.slice(0, Resources.longestTooltipAddress)}…` : url;
  }

  public static formatNoAppName(error: unknown): string {
    return `The app's name wasn't read, so notices name no app: ${Resources.kindOf(error)}.`;
  }

  public static formatNewPageNotOpened(error: unknown): string {
    return `The new page didn't open: ${Resources.kindOf(error)}.`;
  }

  public static formatWindowNotClosed(error: unknown): string {
    return `The window didn't close after its last tab: ${Resources.kindOf(error)}.`;
  }

  public static formatLastTabNotReopened(error: unknown): string {
    return `The tab the last window closed with didn't come back: ${Resources.kindOf(error)}.`;
  }

  public static formatLastTabNotKept(error: unknown): string {
    return `The window's last tab wasn't kept for the next start: ${Resources.kindOf(error)}.`;
  }

  public static formatOpenedFrom(title: string): string {
    return `Opened from ${title}`;
  }

  public static formatNewWindowNotOpened(error: unknown): string {
    return `A page's new window didn't open as a page: ${Resources.kindOf(error)}.`;
  }

  public static formatBrowserDefault(http: boolean | null, https: boolean | null): string {
    if (http === https) {
      if (Object.isNull(http))
        return "Couldn’t tell which browser opens web links.";
      return http ? "This is your default browser." : "This isn’t your default browser.";
    }
    const state = (value: boolean | null): string => Object.isNull(value) ? "unknown" : value ? "default" : "not default";
    return `HTTP: ${state(http)} · HTTPS: ${state(https)}`;
  }

  public static formatLinkNotAllowed(error: unknown): string {
    return `The site of a link the person opened in a new tab didn't join the workspace: ${Resources.kindOf(error)}.`;
  }

  public static formatPressNotFollowed(error: unknown): string {
    return `The person's click on a link to another site wasn't followed: ${Resources.kindOf(error)}.`;
  }

  public static formatDownloadChoiceNotApplied(error: unknown): string {
    return `A tab still saves files as the setting said before: ${Resources.kindOf(error)}.`;
  }

  public static formatDownloadsNotRead(error: unknown): string {
    return `This window's earlier downloads can't be listed: ${Resources.kindOf(error)}.`;
  }

  public static formatDownloadNotChanged(error: unknown): string {
    return `Noldova Desktop didn't answer for a download: ${Resources.kindOf(error)}.`;
  }

  public static formatDownloadAction(action: string, row: DownloadRow): string {
    return `${action}: ${row.name}`;
  }

  public static downloadGlyphOf(row: DownloadRow): IconName {
    return row.isInterrupted ? Resources.downloadGlyphs[WebViewDownloadState.Failed] : Resources.downloadGlyphs[row.state];
  }

  public static formatDownloadProgress(row: DownloadRow): string {
    return `Progress of ${row.name}`;
  }

  public static formatDownloadDetail(row: DownloadRow): string {
    const { received, failure, path } = row.download;
    if (row.isNotShown)
      return failure !== WebViewDownloadFailure.Kept || Object.isNull(path) ? Resources.downloadNotShown : `${Resources.downloadNotShown} It was kept in ${path}`;
    switch (row.state) {
      case WebViewDownloadState.Waiting:
        return Resources.formatDownloadQuestion(row, "this");
      case WebViewDownloadState.Progressing:
        return Resources.formatReceived(row);
      case WebViewDownloadState.Paused:
        return row.isInterrupted ? `${Resources.formatDownloadInterruption(row)} ${Resources.formatReceived(row)}` : `Paused, ${Resources.formatReceived(row)}`;
      case WebViewDownloadState.Completed: {
        const site: string | null = row.pageSite ?? row.fileSite;
        return row.isOpenRefused ? Resources.downloadNotOpened : Object.isNull(site) ? Resources.formatBytes(received) : `${Resources.formatBytes(received)}, ${site}`;
      }
      case WebViewDownloadState.Cancelled:
        return "Cancelled";
      case WebViewDownloadState.Failed:
        return Resources.formatDownloadFailure(row);
    }
  }

  // What a screen reader hears of a download: that it asks, starts, ends or fails, and not what the person did to it themself.
  public static formatDownloadAnnouncement(row: DownloadRow): string | null {
    switch (row.state) {
      case WebViewDownloadState.Waiting:
        return `${Resources.formatDownloadQuestion(row, row.name)}. Open Downloads to answer.`;
      case WebViewDownloadState.Progressing:
        return `Downloading ${row.name}.`;
      case WebViewDownloadState.Completed:
        return `Downloaded ${row.name}.`;
      case WebViewDownloadState.Paused:
        return row.isInterrupted ? `${row.name}: ${Resources.formatDownloadInterruption(row)} Open Downloads to resume it.` : null;
      case WebViewDownloadState.Failed:
        return `${row.name} wasn't downloaded. ${Resources.formatDownloadFailure(row)}`;
      default:
        return null;
    }
  }

  private static formatDownloadQuestion(row: DownloadRow, file: string): string {
    const page: string | null = row.pageSite ?? row.fileSite;
    const from: string = Object.isNull(row.pageSite) || Object.isNull(row.fileSite) || row.pageSite === row.fileSite ? "" : ` from ${row.fileSite}`;
    return `${page ?? "This page"} wants to download ${file}${from}`;
  }

  // Noldova Desktop can't say whether the connection broke or something else did, only that the disk is full.
  private static formatDownloadInterruption(row: DownloadRow): string {
    return row.download.failure === WebViewDownloadFailure.DiskFull ? Resources.diskFull : Resources.interruptedDownload;
  }

  private static formatDownloadFailure(row: DownloadRow): string {
    const { failure, path } = row.download;
    switch (failure) {
      case WebViewDownloadFailure.DiskFull:
        return Resources.diskFull;
      case WebViewDownloadFailure.NotSaved:
        return Resources.downloadNotSaved;
      case WebViewDownloadFailure.Kept:
        return Object.isNull(path) ? Resources.downloadNotMoved : `${Resources.downloadNotMoved} It's kept in ${path}`;
      default:
        return Resources.downloadStopped;
    }
  }

  private static formatReceived(row: DownloadRow): string {
    const { received, total } = row.download;
    if (total === 0)
      return Resources.formatBytes(received);
    const unit: number = Resources.unitOf(total);
    return `${Resources.formatCount(received, unit)} of ${Resources.formatBytes(total)}`;
  }

  private static formatBytes(bytes: number): string {
    const unit: number = Resources.unitOf(bytes);
    return `${Resources.formatCount(bytes, unit)} ${bytes === 1 ? "byte" : String(Resources.byteUnits[unit])}`;
  }

  // One digit after the point below ten of a unit, as in 4.8 MB, and none above.
  private static formatCount(bytes: number, unit: number): string {
    const count: number = bytes / Resources.byteStep ** unit;
    return count.toLocaleString("en-US", { maximumFractionDigits: unit > 0 && count < 10 ? 1 : 0 });
  }

  private static unitOf(bytes: number): number {
    let unit: number = 0;
    while (unit < Resources.byteUnits.length - 1 && Math.round(bytes / Resources.byteStep ** unit) >= Resources.byteStep)
      unit++;
    return unit;
  }

  public static formatViewNotOpened(error: unknown): string {
    return `A page's view didn't open, so its tab shows no page: ${Resources.kindOf(error)}.`;
  }

  public static formatRemovalsNotSettled(error: unknown): string {
    return `Whether something the person removed is still kept of a tab isn't known, so the tab comes back with its address alone: ${Resources.kindOf(error)}.`;
  }

  public static formatNotReady(error: unknown): string {
    return `A page's view wasn't ready before its first address: ${Resources.kindOf(error)}.`;
  }

  public static formatNotOpened(error: unknown): string {
    return `A page didn't go to its first address: ${Resources.kindOf(error)}.`;
  }

  public static formatAnswerItemPath(index: number): string {
    return `${Resources.answerRootPath}.${index}`;
  }

  public static formatActivityNotRead(error: unknown): string {
    return `A teammate's call on a page wasn't shown: ${Resources.kindOf(error)}.`;
  }

  public static formatActivitiesNotRead(error: unknown): string {
    return `The teammates' calls on the pages weren't read again after the runtime started, so the pages show only the calls that start now: ${Resources.kindOf(error)}.`;
  }

  public static formatNotStopped(error: unknown): string {
    return `A teammate's call on a page wasn't stopped: ${Resources.kindOf(error)}.`;
  }

  public static formatOpenPagesNotHeld(error: unknown): string {
    return `The window's open pages weren't held, so another window may open one of them too: ${Resources.kindOf(error)}.`;
  }

  public static formatImageNotRead(error: unknown): string {
    return `The saved tab icon couldn't be read: ${Resources.kindOf(error)}.`;
  }

  public static formatUnusedTabNotShown(error: unknown): string {
    return `Whether an unused new tab came back wasn't read, so another one opens: ${Resources.kindOf(error)}.`;
  }

  public static formatPagesNotPutAway(error: unknown): string {
    return `The tabs from last time weren't put among the closed tabs, so they stay: ${Resources.kindOf(error)}.`;
  }

  public static formatStartPageNotOpened(error: unknown): string {
    return `The page chosen for the start didn't open, so a new tab opens: ${Resources.kindOf(error)}.`;
  }

  public static formatOpenTabsNotCounted(error: unknown): string {
    return `The window's open tabs weren't read, so no new tab opened: ${Resources.kindOf(error)}.`;
  }

  public static formatZoomNotApplied(error: unknown): string {
    return `The zoom of pages in Settings wasn't applied to an open page: ${Resources.kindOf(error)}.`;
  }

  public static formatOpenPagesNotRead(error: unknown): string {
    return `The window's open pages weren't read, so another window may open one of them too: ${Resources.kindOf(error)}.`;
  }

  public static formatRedirectNotFollowed(error: unknown): string {
    return `A typed address's redirect to another site wasn't followed: ${Resources.kindOf(error)}.`;
  }

  public static formatLeftEntryFailed(error: unknown): string {
    return `A typed address the person left failed after it: ${Resources.kindOf(error)}.`;
  }

  public static formatRedirectsNotEnded(error: unknown): string {
    return `A typed address's redirects weren't ended: ${Resources.kindOf(error)}.`;
  }

  public static formatNotLetGo(error: unknown): string {
    return `A page the window claimed wasn't let go, so another window may not open it until this window closes: ${Resources.kindOf(error)}.`;
  }

  // Names the site that asks, never more than its host.
  public static formatPermissionQuestion(origin: string, permissions: readonly WebViewPermission[]): string {
    const host: string = new URL(origin).host;
    return permissions.includes(WebViewPermission.ClipboardRead) ? `${host} wants to read what you copied.` : `${host} wants to use your ${Resources.formatDevices(permissions)}.`;
  }

  public static formatAppLinkQuestion(origin: string, app: string): string {
    return `${new URL(origin).host} wants to open the app ${app}.`;
  }

  public static isAppLink(address: string): boolean {
    const scheme: string | undefined = URL.parse(address)?.protocol.slice(0, -1);
    return !Object.isUndefined(scheme) && !Resources.pageSchemeNames.includes(scheme);
  }

  // Names the page's site, and the one that asks when it is another one, never more than their hosts.
  public static formatSecurityKeyRequest(origin: string, frameOrigin: string | null, hasAccounts: boolean): string {
    const host: string = new URL(origin).host;
    const asking: string = Object.isNull(frameOrigin) ? host : `${new URL(frameOrigin).host}, on ${host},`;
    return hasAccounts ? `${asking} asks which account on your security key to use.` : `${asking} asks for your security key. Plug it in and touch it.`;
  }

  public static formatKeyAccount(name: string, index: number): string {
    return String.isNullOrWhitespace(name) ? `Account ${index + 1}, without a name` : name;
  }

  public static formatDevicesMarker(devices: readonly WebViewPermission[]): string {
    return `This site may use your ${Resources.formatDevices(devices)}`;
  }

  public static glyphOfPermissions(permissions: readonly WebViewPermission[]): IconName {
    return permissions.includes(WebViewPermission.ClipboardRead) ? Resources.clipboardGlyph
      : permissions.includes(WebViewPermission.Camera) ? Resources.cameraGlyph : Resources.microphoneGlyph;
  }

  private static formatDevices(devices: readonly WebViewPermission[]): string {
    return devices.map(t => Resources.sitePermissionNames[t].toLowerCase()).join(" and ");
  }

  public static formatSharedMarker(agentName: string): string {
    return `Shared with ${Resources.formatSharedName(agentName)}`;
  }

  // The agent a tab is shared with, mid-sentence.
  public static formatSharedName(agentName: string): string {
    return String.isNullOrEmpty(agentName.trim()) ? Resources.unnamedSharer : agentName;
  }

  public static formatSharedMessage(name: string, host: string | null): string {
    return Object.isNull(host) ? `Shared with ${name}` : `Shared with ${name} · ${host}`;
  }

  public static formatSharesNotRead(error: unknown): string {
    return `The shared tabs weren't read, so their rows may be missing until the next change: ${Resources.kindOf(error)}.`;
  }

  public static formatPageNotResumed(error: unknown): string {
    return `A tab an agent acted in wasn't opened to any site again, so it keeps to the workspace's sites: ${Resources.kindOf(error)}.`;
  }

  public static formatSiteZoomsNotRead(error: unknown): string {
    return `The zoom of the sites the person zoomed wasn't read: ${Resources.kindOf(error)}.`;
  }

  public static formatSiteZoomNotKept(error: unknown): string {
    return `The zoom the person gave a site wasn't kept: ${Resources.kindOf(error)}.`;
  }

  public static formatListedPagesNotRead(error: unknown): string {
    return `The tabs that keep to the workspace's sites weren't read, so a refused page there may give another reason until the next change: ${Resources.kindOf(error)}.`;
  }

  public static formatShareNotRead(error: unknown): string {
    return `A change to the shared tabs wasn't read, so their rows may be out of date: ${Resources.kindOf(error)}.`;
  }

  public static formatTabNotAsleep(error: unknown): string {
    return `A tab wasn't put to sleep: ${Resources.kindOf(error)}.`;
  }

  public static formatNotShared(error: unknown): string {
    return `The tab wasn't shared: ${Resources.kindOf(error)}.`;
  }

  public static formatSharingNotStopped(error: unknown): string {
    return `The tab's sharing may not have stopped: ${Resources.kindOf(error)}.`;
  }

  public static formatNotKept(error: unknown): string {
    return `A page's record wasn't kept or forgotten, so the window may not restore it: ${Resources.kindOf(error)}.`;
  }

  public static formatIgnoredSites(places: readonly number[]): string {
    return `The sites that always open in the system's browser ignore the entries that aren't hosts, at ${places.join(", ")} in the list.`;
  }

  public static formatBlockingNotRead(error: unknown): string {
    return `What the ad blocker did on a page wasn't read: ${Resources.kindOf(error)}.`;
  }

  public static formatBlockingNotTurned(error: unknown): string {
    return `Whether ads are blocked on a site wasn't saved: ${Resources.kindOf(error)}.`;
  }

  public static formatTrackingNotTurned(error: unknown): string {
    return `Whether cross-site tracking is stopped on a site wasn't saved: ${Resources.kindOf(error)}.`;
  }

  public static formatTrackingNotReady(error: unknown): string {
    return `A page loads again before its view surely has the choice about cross-site tracking: ${Resources.kindOf(error)}.`;
  }

  public static formatFilterListsNotRead(error: unknown): string {
    return `The filter lists' state wasn't read: ${Resources.kindOf(error)}.`;
  }

  public static formatBlockedHosts(hosts: readonly BlockedHost[]): string {
    const named: string = hosts.slice(0, Resources.mostNamedHosts).map(t => `${t.host} (${t.count.toLocaleString("en-US")})`).join(", ");
    return hosts.length > Resources.mostNamedHosts ? `${named} and more` : named;
  }

  public static formatBlocking(blocking: PageBlocking | null): string {
    if (blocking?.state === BlockingState.Off)
      return blocking.tracking === BlockingState.SiteOff ? Resources.trackingNotStopped : Resources.trackingStopped;
    if (blocking?.state === BlockingState.SiteOff)
      return Resources.siteNotBlocked;
    if (blocking?.state === BlockingState.NoLists)
      return Resources.noFilterLists;
    const count: number = blocking?.count ?? 0;
    return count === 0 ? Resources.nothingBlocked : `${count.toLocaleString("en-US")} ${count === 1 ? "request" : "requests"} blocked on this page`;
  }

  // Whether Settings turns ad blocking and tracking protection off everywhere, or nothing is known of either on the page.
  public static isShieldOff(blocking: PageBlocking | null): boolean {
    return Object.isNull(blocking) || (blocking.state === BlockingState.Off && blocking.tracking === BlockingState.Off && !blocking.isTrackingPending);
  }

  public static formatShield(blocking: PageBlocking | null): string {
    if (Resources.isShieldOff(blocking))
      return Resources.siteDetails;
    if (blocking?.isTrackingPending !== true)
      return Resources.formatBlocking(blocking);
    return blocking.state === BlockingState.Off ? Resources.trackingNeedsReload : `${Resources.formatBlocking(blocking)}. ${Resources.trackingNeedsReload}`;
  }

  public static formatTracking(blocking: PageBlocking | null, canTurnOff: boolean): string {
    const isWanted: boolean = blocking?.tracking === BlockingState.On;
    if (blocking?.isTrackingPending === true)
      return isWanted ? Resources.trackingMayBeOffDetail : Resources.trackingMayBeOnDetail;
    return !isWanted ? Resources.trackingNotStoppedDetail : canTurnOff ? Resources.trackingStoppedDetail : Resources.trackingKeptDetail;
  }

  public static formatListsUpdated(updatedAt: number): string {
    return `Updated ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(updatedAt)}`;
  }

  public static formatSiteDataDeleted(deletedAt: number): string {
    return `Deleted ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(deletedAt)}. An open page may look signed in until you reload it.`;
  }

  public static formatClearingDetail(choice: ClearingChoice, sites: string): string {
    switch (choice) {
      case ClearingChoice.History:
        return "The pages you visited and the tabs you closed.";
      case ClearingChoice.SiteData:
        return `Signs you out of ${sites} on this computer. Their saved pictures and files go too.`;
      case ClearingChoice.SavedFiles:
        return `${sites.slice(0, 1).toUpperCase()}${sites.slice(1)} may open a little slower the next time.`;
      case ClearingChoice.Answers:
        return `Your answers about the camera, the microphone and copied text are removed, so ${sites} ask again.`;
    }
  }

  public static formatNotAllCleared(choices: readonly ClearingChoice[]): string {
    return `Not cleared: ${choices.map(t => Resources.clearingNames[t]).join(", ")}. ${Resources.tryClearingAgain}`;
  }

  public static formatNotCleared(choice: ClearingChoice, error: unknown): string {
    return `Clearing the browsing data left ${choice}: ${Resources.kindOf(error)}.`;
  }

  public static formatIgnoredAwakeSites(places: readonly number[]): string {
    return `The sites that stay awake ignore the entries that aren't hosts, at ${places.join(", ")} in the list.`;
  }

  public static formatIgnoredPopupSites(places: readonly number[]): string {
    return `The sites allowed to open pop-ups ignore the entries that aren't hosts, at ${places.join(", ")} in the list.`;
  }

  public static formatRefusedSites(entries: readonly string[]): string {
    const named: string = entries.map(t => `"${t}"`).join(", ");
    return `${named} ${entries.length === 1 ? "isn't a host" : "aren't hosts"}. Enter hosts separated by commas, such as example.com.`;
  }

  public static formatRefusedTrackingSites(hosts: readonly string[]): string {
    return `${hosts.map(t => `"${t}"`).join(", ")} can't be left out. Enter at most 1,000 hosts of letters, digits, hyphens and dots, separated by commas, such as example.com.`;
  }

  public static formatRefusedLocalSites(entries: readonly string[]): string {
    const named: string = entries.map(t => `"${t}"`).join(", ");
    return `${named} ${entries.length === 1 ? "isn't a site's address" : "aren't sites' addresses"} on this computer or network. Enter addresses with http:// or https://, as localhost or an IP address, and no path, separated by commas, such as http://localhost:4173; for a server on 0.0.0.0, enter http://127.0.0.1:<port>.`;
  }

  public static formatDefaultSchemeAddress(entry: string): string {
    return `${Resources.defaultScheme}${entry}`;
  }

  public static formatFrontPage(host: string): string {
    return `${Resources.formatDefaultSchemeAddress(host)}${Resources.pathStart}`;
  }

  public static formatLoaded(page: string): string {
    return `${page} loaded.`;
  }

  private static formatCounted(count: number, name: string): readonly string[] {
    if (count === 0)
      return [];
    return [count === 1 ? `the ${name}` : `the ${count} ${name}s`];
  }

  // A public site's origin over http or https: the only kind the workspace's site list can be missing, since typing its address adds
  // it to the list; any other origin, or an opaque one's address, is refused by its kind, whatever the list says.
  public static isPublicWebOrigin(origin: string): boolean {
    return Resources.kindOfWeb(origin) === AddressKind.Public;
  }

  // macOS gives an app no way to ask whether it may open devices on the person's network: a refusal looks like a device that is off.
  private static isUnreachableDevice(address: string, reason: string): boolean {
    return reason === Resources.unreachableFailure && Resources.kindOfWeb(address) === AddressKind.Private;
  }

  private static formatLocalNetworkHint(appName: string): string {
    return `The device may be off, or macOS doesn't let ${appName} open devices on your network. `
      + `To allow it, open System Settings, then Privacy & Security, then Local Network, and turn on ${appName}.`;
  }

  private static kindOfWeb(address: string): AddressKind | null {
    const parsed: URL | null = URL.parse(address);
    return !Object.isNull(parsed) && Resources.webSchemeNames.includes(parsed.protocol.slice(0, -Resources.schemeEnd.length)) ? AddressKinds.ofHost(parsed.hostname) : null;
  }

  private static kindOf(error: unknown): string {
    if (error instanceof Error)
      return error.name;
    return typeof error;
  }
}
