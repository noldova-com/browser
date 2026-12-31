/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BookmarkEditRequest, BookmarkFolderRequest, BookmarkMoveRequest, BookmarkPageRequest, BookmarkRequest, BrowsingDataPart, BrowsingDataRequest, ClosedPageRequest, KeepTabGroupRequest, HistoryRequest, OpenPagesRequest, PageClosingRequest,
  PageOpeningRequest, PageRecord, PageRequest, PageShareRequest, PageStopRequest, SearchRequest, SiteRequest, SuggestionRequest, type TypedAddressRequest, TypedRedirectRequest,
  SiteList, SiteListingRequest, SiteZoomsRequest, VisitRequest, ZoomRequest } from "@noldova/browser.protocol";

import { PageInstanceInvalidException } from "../exceptions/page-instance-invalid.exception.ts";
import { PageUrlInvalidException } from "../exceptions/page-url-invalid.exception.ts";
import { ShareRequestInvalidException } from "../exceptions/share-request-invalid.exception.ts";
import { WindowRequestUnreadException } from "../exceptions/window-request-unread.exception.ts";
import { ZoomRequestInvalidException } from "../exceptions/zoom-request-invalid.exception.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import { Resources } from "../resources.ts";
import type { JsonValue } from "../types/json-value.ts";
import { TypedAddressRequests } from "./typed-address-requests.ts";
import { WindowRequests } from "./window-requests.ts";

export class PageRequests {
  public static readRecord(params: JsonValue): PageRecord {
    const record: PageRecord = WindowRequests.read(() => PageRecord.fromJson(params));
    PageRequests.checkRecord(record.instance, record.profileKey, record.url);
    return record;
  }

  public static readRedirect(params: JsonValue): TypedRedirectRequest {
    const redirect: TypedRedirectRequest = WindowRequests.read(() => TypedRedirectRequest.fromJson(params));
    PageRequests.checkRecord(redirect.instance, redirect.profileKey, redirect.url);
    return redirect;
  }

  public static readTypedAddress(params: JsonValue): TypedAddressRequest {
    const request: TypedAddressRequest = TypedAddressRequests.read(params);
    if (request.instance !== null)
      PageRequests.checkInstance(request.instance);
    return request;
  }

  public static readSearch(params: JsonValue): SearchRequest {
    const request: SearchRequest = WindowRequests.read(() => SearchRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    return request;
  }

  public static readSuggestion(params: JsonValue): SuggestionRequest {
    return WindowRequests.read(() => SuggestionRequest.fromJson(params));
  }

  public static readHistory(params: JsonValue): HistoryRequest {
    return WindowRequests.read(() => HistoryRequest.fromJson(params));
  }

  public static readVisit(params: JsonValue): VisitRequest {
    return WindowRequests.read(() => VisitRequest.fromJson(params));
  }

  public static readSite(params: JsonValue): SiteRequest {
    return WindowRequests.read(() => SiteRequest.fromJson(params));
  }

  public static readBookmark(params: JsonValue): BookmarkRequest {
    return WindowRequests.read(() => BookmarkRequest.fromJson(params));
  }

  public static readBookmarkPage(params: JsonValue): BookmarkPageRequest {
    return WindowRequests.read(() => BookmarkPageRequest.fromJson(params));
  }

  public static readBookmarkFolder(params: JsonValue): BookmarkFolderRequest {
    return WindowRequests.read(() => BookmarkFolderRequest.fromJson(params));
  }

  public static readBookmarkEdit(params: JsonValue): BookmarkEditRequest {
    return WindowRequests.read(() => BookmarkEditRequest.fromJson(params));
  }

  public static readBookmarkMove(params: JsonValue): BookmarkMoveRequest {
    return WindowRequests.read(() => BookmarkMoveRequest.fromJson(params));
  }

  public static readPage(params: JsonValue): PageRequest {
    const request: PageRequest = WindowRequests.read(() => PageRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    return request;
  }

  public static readClosing(params: JsonValue): PageClosingRequest {
    const request: PageClosingRequest = WindowRequests.read(() => PageClosingRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    return request;
  }

  public static readClosedPage(params: JsonValue): ClosedPageRequest {
    const request: ClosedPageRequest = WindowRequests.read(() => ClosedPageRequest.fromJson(params));
    if (!Object.isNull(request.instance))
      PageRequests.checkInstance(request.instance);
    return request;
  }

  public static readTabGroup(params: JsonValue): KeepTabGroupRequest {
    const request: KeepTabGroupRequest = WindowRequests.read(() => KeepTabGroupRequest.fromJson(params));
    for (const instance of request.instances)
      PageRequests.checkInstance(instance);
    return request;
  }

  public static readOpening(params: JsonValue): PageOpeningRequest {
    const request: PageOpeningRequest = WindowRequests.read(() => PageOpeningRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    PageRequests.checkInstance(request.opener);
    return request;
  }

  public static readOpenPages(params: JsonValue): OpenPagesRequest {
    const request: OpenPagesRequest = WindowRequests.read(() => OpenPagesRequest.fromJson(params));
    for (const instance of request.instances)
      PageRequests.checkInstance(instance);
    return request;
  }

  public static readStop(params: JsonValue): PageStopRequest {
    const request: PageStopRequest = WindowRequests.read(() => PageStopRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    return request;
  }

  public static readShare(params: JsonValue): PageShareRequest {
    const request: PageShareRequest = WindowRequests.read(() => PageShareRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    if (request.session === "" || request.session.length > Resources.maximumSessionLength || request.agentName.length > Resources.maximumNameLength)
      throw new ShareRequestInvalidException();
    return request;
  }

  public static readSiteZooms(params: JsonValue): SiteZoomsRequest {
    const request: SiteZoomsRequest = WindowRequests.read(() => SiteZoomsRequest.fromJson(params));
    TypedAddressRequests.checkProfileKey(request.profileKey);
    return request;
  }

  public static readZoom(params: JsonValue): ZoomRequest {
    const request: ZoomRequest = WindowRequests.read(() => ZoomRequest.fromJson(params));
    PageRequests.checkInstance(request.instance);
    const { host, zoom }: ZoomRequest = request;
    if (host.length > Resources.longestHost || URL.parse(`https://${host}`)?.hostname !== host || !Object.isNull(zoom) && !(zoom >= Resources.leastZoom && zoom <= Resources.greatestZoom))
      throw new ZoomRequestInvalidException();
    return request;
  }

  public static readSiteListing(params: JsonValue): SiteListingRequest {
    const request: SiteListingRequest = WindowRequests.read(() => SiteListingRequest.fromJson(params));
    if (!Resources.siteListSettings.includes(request.setting))
      throw new WindowRequestUnreadException(Resources.settingPath);
    if (request.host.length > Resources.longestHost || SiteList.siteOf(`https://${request.host}`) !== request.host)
      throw new WindowRequestUnreadException(Resources.hostPath);
    return request;
  }

  public static readBrowsingData(params: JsonValue): BrowsingDataRequest {
    const request: BrowsingDataRequest = WindowRequests.read(() => BrowsingDataRequest.fromJson(params));
    TypedAddressRequests.checkProfileKey(request.profileKey);
    if (request.part === BrowsingDataPart.History && request.profileKey !== Resources.linkProfile)
      throw new WindowRequestUnreadException(Resources.profileKeyPath);
    return request;
  }

  private static checkRecord(instance: string, profileKey: string, url: string): void {
    PageRequests.checkInstance(instance);
    TypedAddressRequests.checkProfileKey(profileKey);
    if (url.length > BrowserLimits.maximumUrlLength)
      throw new PageUrlInvalidException();
  }

  private static checkInstance(instance: string): void {
    if (!Resources.instancePattern.test(instance))
      throw new PageInstanceInvalidException();
  }
}
