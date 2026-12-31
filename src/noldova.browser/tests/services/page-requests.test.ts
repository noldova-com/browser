/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PageInstanceInvalidException } from "../../src/exceptions/page-instance-invalid.exception.ts";
import { PageUrlInvalidException } from "../../src/exceptions/page-url-invalid.exception.ts";
import { ProfileKeyInvalidException } from "../../src/exceptions/profile-key-invalid.exception.ts";
import { ShareRequestInvalidException } from "../../src/exceptions/share-request-invalid.exception.ts";
import type { WindowRequestMalformedException } from "../../src/exceptions/window-request-malformed.exception.ts";
import { WindowRequestUnreadException } from "../../src/exceptions/window-request-unread.exception.ts";
import { ZoomRequestInvalidException } from "../../src/exceptions/zoom-request-invalid.exception.ts";
import { PageRequests } from "../../src/services/page-requests.ts";
import type { JsonValue } from "../../src/types/json-value.ts";

type Failure = new (...args: never[]) => WindowRequestMalformedException;

describe("PageRequests", () => {
  const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

  it("reads a page's record, its instance and a workspace's profile key", () => {
    expect(PageRequests.readRecord({ instance, profileKey: "workspace-1", url: "https://docs.example.com/" }))
      .toEqual({ instance, profileKey: "workspace-1", url: "https://docs.example.com/" });
    expect(PageRequests.readRecord({ instance, profileKey: "workspace-1", url: "" })).toEqual({ instance, profileKey: "workspace-1", url: "" });
    expect(PageRequests.readRedirect({ instance, profileKey: "workspace-1", url: "https://www.example.com/" }))
      .toEqual({ instance, profileKey: "workspace-1", url: "https://www.example.com/" });
    expect(PageRequests.readPage({ instance })).toEqual({ instance });
    expect(PageRequests.readOpening({ instance, opener: "7c9e6679-7425-40de-944b-e07fc1f90ae7" })).toEqual({ instance, opener: "7c9e6679-7425-40de-944b-e07fc1f90ae7", isByPage: false });
    expect([PageRequests.readTypedAddress({ profileKey: "workspace-1", url: "https://example.com/", instance, isPressed: true }), PageRequests.readTypedAddress({ profileKey: "workspace-1", url: "" })])
      .toEqual([{ profileKey: "workspace-1", url: "https://example.com/", instance, isPressed: true, opensLocal: false },
        { profileKey: "workspace-1", url: "", instance: null, isPressed: false, opensLocal: false }]);
    expect(PageRequests.readTypedAddress({ profileKey: "workspace-1", url: "http://127.0.0.1/", instance, opensLocal: true }))
      .toEqual({ profileKey: "workspace-1", url: "http://127.0.0.1/", instance, isPressed: false, opensLocal: true });
    expect([PageRequests.readClosing({ instance }), PageRequests.readClosing({ instance, title: "" }), PageRequests.readClosedPage({ instance }), PageRequests.readClosedPage({ instance: null })])
      .toEqual([{ instance }, { instance, title: "" }, { instance }, { instance: null }]);
    expect(PageRequests.readTabGroup({ name: "Garden", color: "Green", instances: [instance] })).toEqual({ name: "Garden", color: "Green", instances: [instance] });
    expect(() => PageRequests.readTabGroup({ name: "Garden", color: "Green", instances: [instance, "other"] })).toThrow(PageInstanceInvalidException);
    expect([PageRequests.readOpenPages({ instances: [instance] }), PageRequests.readOpenPages({ instances: [] })]).toEqual([{ instances: [instance] }, { instances: [] }]);
    const cleared: readonly JsonValue[] = [{ profileKey: "workspace-1", part: "SiteData", since: null }, { profileKey: "links", part: "History", since: 1 }];
    expect(cleared.map(t => PageRequests.readBrowsingData(t))).toEqual(cleared);
    expect([PageRequests.readHistory({ text: "a", before: null }), PageRequests.readVisit({ id: 1 }), PageRequests.readSite({ host: "example.com" })])
      .toEqual([{ text: "a", before: null }, { id: 1 }, { host: "example.com" }]);
    const known: JsonValue = { id: 1, folder: null, name: "b", url: null, isFavorite: false };
    expect([PageRequests.readBookmark({ id: 1, inside: [2] }), PageRequests.readBookmarkPage({ url: "https://example.com/", name: "a", image: null }), PageRequests.readBookmarkFolder({ folder: 2, name: "a" }),
      PageRequests.readBookmarkEdit({ id: 1, name: "a", url: null, folder: null, isFavorite: false, known }), PageRequests.readBookmarkMove({ id: 1, folder: null, place: 0 })])
      .toEqual([{ id: 1, inside: [2] }, { url: "https://example.com/", name: "a", image: null }, { folder: 2, name: "a" }, { id: 1, name: "a", url: null, folder: null, isFavorite: false, known },
        { id: 1, folder: null, place: 0 }]);
    expect([PageRequests.readStop({ instance, isTakingOver: true }), PageRequests.readStop({ instance, isTakingOver: false })])
      .toEqual([{ instance, isTakingOver: true }, { instance, isTakingOver: false }]);
  });

  it("takes an address of the longest length a view takes, and fails a longer one", () => {
    const longest: string = `https://a.example/${"a".repeat(32_768 - 18)}`;

    expect(PageRequests.readRecord({ instance, profileKey: "workspace-1", url: longest }).url).toBe(longest);
    expect(() => PageRequests.readRecord({ instance, profileKey: "workspace-1", url: `${longest}a` })).toThrow(PageUrlInvalidException);
  });

  it("fails a request that isn't an object, lacks a field, has one of the wrong kind or one it doesn't name", () => {
    const records: readonly JsonValue[] = [null, "page", [instance], { profileKey: "workspace-1", url: "" }, { instance, url: "" }, { instance, profileKey: "workspace-1" },
      { instance, profileKey: "workspace-1", url: 1 }, { instance, profileKey: "workspace-1", url: "", extra: true }];
    for (const params of records) {
      expect(() => PageRequests.readRecord(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
      expect(() => PageRequests.readRedirect(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
    }
    for (const params of [null, 1, {}, { instance: 1 }, { instance, extra: true }])
      expect(() => PageRequests.readPage(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
    for (const params of [null, {}, { instance }, { opener: instance }, { instance, opener: 1 }, { instance, opener: instance, extra: true }])
      expect(() => PageRequests.readOpening(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
    for (const params of [null, true, {}, { profileKey: "workspace-1" }, { profileKey: "workspace-1", part: "SiteData", since: null, instance }, { profileKey: "workspace-1", part: "History", since: null }])
      expect(() => PageRequests.readBrowsingData(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
    for (const params of [null, { isTakingOver: true }, { instance }, { instance, isTakingOver: "yes" }, { instance, isTakingOver: true, url: "" }])
      expect(() => PageRequests.readStop(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
    for (const params of [null, [], {}, { instances: "page" }, { instances: [1] }, { instances: [], instance }])
      expect(() => PageRequests.readOpenPages(params), JSON.stringify(params)).toThrow(WindowRequestUnreadException);
  });

  it("names the field it doesn't read", () => {
    expect(() => PageRequests.readPage({ instance, extra: true })).toThrow(expect.objectContaining({ path: "$.extra" }));
  });

  it("fails an instance or a profile key the runtime doesn't take", () => {
    const records: readonly (readonly [JsonValue, Failure])[] = [
      [{ instance: instance.toUpperCase(), profileKey: "workspace-1", url: "" }, PageInstanceInvalidException],
      [{ instance: "1", profileKey: "workspace-1", url: "" }, PageInstanceInvalidException], [{ instance, profileKey: "Workspace", url: "" }, ProfileKeyInvalidException]
    ];
    for (const [params, failure] of records) {
      expect(() => PageRequests.readRecord(params), JSON.stringify(params)).toThrow(failure);
      expect(() => PageRequests.readRedirect(params), JSON.stringify(params)).toThrow(failure);
    }
    expect(() => PageRequests.readPage({ instance: "page" })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readOpening({ instance: "page", opener: instance })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readOpening({ instance, opener: "page" })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readTypedAddress({ profileKey: "workspace-1", url: "", instance: "page" })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readTypedAddress({ profileKey: "Workspace", url: "", instance })).toThrow(ProfileKeyInvalidException);
    expect(() => PageRequests.readBrowsingData({ profileKey: "-workspace", part: "SiteData", since: null })).toThrow(ProfileKeyInvalidException);
    expect(() => PageRequests.readStop({ instance: "page", isTakingOver: true })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readOpenPages({ instances: [instance, "page"] })).toThrow(PageInstanceInvalidException);
  });

  it("reads a site for one of the lists the windows' menus change, and fails another setting and what is no site", () => {
    const request = { setting: "browser.popupSites", host: "example.com", isListed: true };

    for (const setting of ["browser.popupSites", "browser.unblockedSites", "browser.trackingSites"])
      expect(PageRequests.readSiteListing({ ...request, setting })).toEqual({ ...request, setting });
    for (const setting of ["browser.localSites", "browser.saveHistory", ""])
      expect(() => PageRequests.readSiteListing({ ...request, setting }), setting).toThrow("$.setting");
    for (const host of ["", "Example.com", "example.com:8080", "example.com, other.example", "https://example.com", "[::1]", `${"h".repeat(252)}.com`])
      expect(() => PageRequests.readSiteListing({ ...request, host }), host).toThrow("$.host");
    expect(() => PageRequests.readSiteListing({ ...request, isListed: 1 })).toThrow(WindowRequestUnreadException);
  });

  it("reads a zoom from 0.25 to 5 with a host name of up to 255 characters, or none, and fails any other", () => {
    const taken: readonly JsonValue[] = [{ instance, host: "h".repeat(255), zoom: 0.25 }, { instance, host: "example.com", zoom: 5 }];

    expect(taken.map(t => PageRequests.readZoom(t))).toEqual(taken);
    expect(PageRequests.readZoom({ instance, host: "example.com" })).toEqual({ instance, host: "example.com", zoom: null });
    for (const params of [{ instance, host: "" }, { instance, host: "Example.com" }, { instance, host: "example.com:8080" }, { instance, host: "example.com/a" }, { instance, host: "h".repeat(256) }, { instance, host: "example.com", zoom: 0.24 }, { instance, host: "example.com", zoom: 5.1 }])
      expect(() => PageRequests.readZoom(params), JSON.stringify(params)).toThrow(ZoomRequestInvalidException);
    expect(() => PageRequests.readZoom({ instance: "page", host: "example.com" })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readZoom({ instance, host: 1 })).toThrow(WindowRequestUnreadException);
  });

  it("reads a share by the page, a session of up to 256 characters and an agent's name of up to 80, and fails any other", () => {
    const longest: JsonValue = { instance, session: "s".repeat(256), agentName: "a".repeat(80) };

    expect([PageRequests.readShare({ instance, session: "session-1", agentName: "" }), PageRequests.readShare(longest)])
      .toEqual([{ instance, session: "session-1", agentName: "" }, longest]);
    for (const params of [{ instance, session: "", agentName: "Scout" }, { instance, session: "s".repeat(257), agentName: "Scout" },
      { instance, session: "session-1", agentName: "a".repeat(81) }])
      expect(() => PageRequests.readShare(params), JSON.stringify(params)).toThrow(ShareRequestInvalidException);
    expect(() => PageRequests.readShare({ instance: "page", session: "session-1", agentName: "Scout" })).toThrow(PageInstanceInvalidException);
    expect(() => PageRequests.readShare({ instance, session: "session-1" })).toThrow(WindowRequestUnreadException);
  });
});
