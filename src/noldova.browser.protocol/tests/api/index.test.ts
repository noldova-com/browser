/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import * as api from "../../src/api/index.ts";
import { AddressKind } from "../../src/enums/address-kind.ts";
import { PageAction } from "../../src/enums/page-action.ts";
import { PageActivityState } from "../../src/enums/page-activity-state.ts";
import { PageRefusalCause } from "../../src/enums/page-refusal-cause.ts";
import { SearchEngine } from "../../src/enums/search-engine.ts";
import { TypedAddressAnswerKind } from "../../src/enums/typed-address-answer-kind.ts";
import { TypedAddressRefusal } from "../../src/enums/typed-address-refusal.ts";
import { AddressKinds } from "../../src/models/address-kinds.ts";
import { AddressLimits } from "../../src/models/address-limits.ts";
import { BrowserEvents } from "../../src/models/browser-events.ts";
import { BrowserMethods } from "../../src/models/browser-methods.ts";
import { BrowserToolNames } from "../../src/models/browser-tool-names.ts";
import { BrowsingDataLeft } from "../../src/models/browsing-data-left.ts";
import { BrowsingDataRequest } from "../../src/models/browsing-data-request.ts";
import { HeldPages } from "../../src/models/held-pages.ts";
import { ListedPages } from "../../src/models/listed-pages.ts";
import { LocalSites } from "../../src/models/local-sites.ts";
import { OpenPagesRequest } from "../../src/models/open-pages-request.ts";
import { PageActivity } from "../../src/models/page-activity.ts";
import { PageAgent } from "../../src/models/page-agent.ts";
import { PageBox } from "../../src/models/page-box.ts";
import { ElementFactsScript } from "../../src/models/element-facts-script.ts";
import { PageChangeScript } from "../../src/models/page-change-script.ts";
import { PageClaim } from "../../src/models/page-claim.ts";
import { PageOpeningRequest } from "../../src/models/page-opening-request.ts";
import { PagePoint } from "../../src/models/page-point.ts";
import { PageRecord } from "../../src/models/page-record.ts";
import { PageRefusal } from "../../src/models/page-refusal.ts";
import { PageRequest } from "../../src/models/page-request.ts";
import { PageShare } from "../../src/models/page-share.ts";
import { PageShareRequest } from "../../src/models/page-share-request.ts";
import { PageShares } from "../../src/models/page-shares.ts";
import { PageStopRequest } from "../../src/models/page-stop-request.ts";
import { PutAwayPages } from "../../src/models/put-away-pages.ts";
import { SearchOpening } from "../../src/models/search-opening.ts";
import { SearchRequest } from "../../src/models/search-request.ts";
import { SuggestedPhrases } from "../../src/models/suggested-phrases.ts";
import { SuggestibleText } from "../../src/models/suggestible-text.ts";
import { SuggestionRequest } from "../../src/models/suggestion-request.ts";
import { TypedAddressAllowed } from "../../src/models/typed-address-allowed.ts";
import { TypedAddressLeft } from "../../src/models/typed-address-left.ts";
import { TypedAddressRefused } from "../../src/models/typed-address-refused.ts";
import { TypedAddressRequest } from "../../src/models/typed-address-request.ts";
import { TypedRedirectRequest } from "../../src/models/typed-redirect-request.ts";
import { TypedSites } from "../../src/models/typed-sites.ts";
import { TypedAddressAnswerReader } from "../../src/services/typed-address-answer.reader.ts";

describe("@noldova/browser.protocol", () => {
  it("exports exactly its public values", () => {
    expect(Object.keys(api).sort()).toEqual([
      "AddressKind", "AddressKinds", "AddressLimits", "BlockedHost", "BlockingState", "Bookmark", "BookmarkEditRequest", "BookmarkFolderRequest", "BookmarkListing", "BookmarkMoveRequest", "BookmarkPageRequest", "BookmarkRequest", "BookmarkTree", "BrowserEvents", "BrowserMethods", "BrowserToolNames", "BrowsingDataLeft", "BrowsingDataPart", "BrowsingDataRequest", "ClosedPage", "ClosedPageListing", "ClosedPageRequest", "ElementFactsScript", "FilterLists", "HeldPages", "HistoryListing", "HistoryRequest", "HistoryVisit", "KeepTabGroupRequest", "KeptGroupPages", "KeptTabGroup", "KeptTabGroupListing", "ListedPages", "LocalSites", "OpenPagesRequest",
      "PageAction", "PageActivity", "PageActivityState", "PageAgent", "PageBlocking", "PageBox", "PageChangeScript", "PageClaim", "PageClosingRequest", "PageOpeningRequest", "PagePoint", "PageRecord", "PageRefusal", "PageRefusalCause", "PageRequest",
      "PageShare", "PageShareRequest", "PageShares", "PageStopRequest", "PutAwayPages", "SearchEngine", "SearchOpening", "SearchRequest", "SiteFit", "SiteIcon", "SiteList", "SiteListingRequest", "SiteRequest", "SiteZooms", "SiteZoomsRequest", "SuggestedPhrases", "SuggestibleText", "SuggestionRequest",
      "TrackingSites", "TypedAddressAllowed", "TypedAddressAnswerKind", "TypedAddressAnswerReader",
      "TypedAddressLeft", "TypedAddressRefusal", "TypedAddressRefused",
      "TypedAddressRequest", "TypedRedirectRequest", "TypedSites", "VisitRequest", "ZoomRequest"
    ]);
    expect([api.AddressKind, api.PageAction, api.PageActivityState, api.PageRefusalCause, api.TypedAddressAnswerKind, api.TypedAddressRefusal, api.SearchEngine])
      .toEqual([AddressKind, PageAction, PageActivityState, PageRefusalCause, TypedAddressAnswerKind, TypedAddressRefusal, SearchEngine]);
    expect([
      api.AddressKinds, api.AddressLimits, api.BrowserEvents, api.BrowserMethods, api.BrowserToolNames, api.BrowsingDataLeft, api.BrowsingDataRequest, api.ElementFactsScript, api.HeldPages, api.ListedPages, api.LocalSites, api.OpenPagesRequest,
      api.PageActivity, api.PageAgent, api.PageBox, api.PageChangeScript, api.PageClaim, api.PagePoint, api.PageRecord, api.PageRefusal, api.PageRequest, api.PageStopRequest,
      api.PageShare, api.PageShareRequest, api.PageShares, api.TypedAddressAllowed, api.TypedAddressRefused, api.TypedAddressRequest, api.TypedRedirectRequest,
      api.TypedAddressAnswerReader, api.TypedAddressLeft, api.PageOpeningRequest, api.PutAwayPages, api.SearchOpening, api.SearchRequest, api.SuggestedPhrases, api.SuggestibleText, api.SuggestionRequest, api.TypedSites
    ].map((t, index) => t === [
      AddressKinds, AddressLimits, BrowserEvents, BrowserMethods, BrowserToolNames, BrowsingDataLeft, BrowsingDataRequest, ElementFactsScript, HeldPages, ListedPages, LocalSites, OpenPagesRequest, PageActivity, PageAgent, PageBox,
      PageChangeScript, PageClaim, PagePoint, PageRecord, PageRefusal, PageRequest, PageStopRequest, PageShare, PageShareRequest, PageShares,
      TypedAddressAllowed, TypedAddressRefused, TypedAddressRequest, TypedRedirectRequest, TypedAddressAnswerReader, TypedAddressLeft, PageOpeningRequest,
      PutAwayPages, SearchOpening, SearchRequest, SuggestedPhrases, SuggestibleText, SuggestionRequest, TypedSites
    ][index])).toEqual(Array.from({ length: 39 }, () => true));
  });

  it("spells each enum's wire values as its members' names", () => {
    expect([AddressKind, PageAction, PageActivityState, PageRefusalCause, TypedAddressAnswerKind, TypedAddressRefusal, SearchEngine].map(t => Object.entries(t))).toEqual([
      [["Public", "Public"], ["Loopback", "Loopback"], ["Private", "Private"], ["LinkLocal", "LinkLocal"], ["Unspecified", "Unspecified"]],
      [["Navigating", "Navigating"], ["Reading", "Reading"], ["Clicking", "Clicking"], ["Typing", "Typing"], ["PressingKey", "PressingKey"], ["Waiting", "Waiting"]],
      [["Acting", "Acting"], ["Asking", "Asking"], ["Idle", "Idle"], ["Ended", "Ended"]],
      [["Denied", "Denied"], ["Name", "Name"]],
      [["Allowed", "Allowed"], ["Refused", "Refused"], ["Left", "Left"]],
      [["NotAnAddress", "NotAnAddress"], ["NotWeb", "NotWeb"], ["TooLong", "TooLong"], ["Credentials", "Credentials"], ["Local", "Local"], ["NeverAllowed", "NeverAllowed"]],
      [["DuckDuckGo", "DuckDuckGo"], ["Bing", "Bing"], ["Google", "Google"], ["Brave", "Brave"]]
    ]);
  });
});
