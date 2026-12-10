/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageShare, PageShares } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import type { TabShare } from "../../src/models/tab-share.ts";
import { TabShares } from "../../src/models/tab-shares.ts";
import type { JsonObject } from "../../src/types/json-value.ts";

const MAIL: string = "https://mail.example.com";

describe("TabShares", () => {
  let published: JsonObject[];
  let shares: TabShares;

  beforeEach(() => {
    published = [];
    shares = new TabShares(t => published.push(t));
  });

  function shareOf(instance: string): TabShare {
    const share: TabShare | null = shares.find(instance);
    if (Object.isNull(share))
      throw new Error(`${instance} isn't shared.`);
    return share;
  }

  function sent(): PageShares | undefined {
    const last: JsonObject | undefined = published.at(-1);
    return Object.isUndefined(last) ? undefined : PageShares.fromJson(last);
  }

  it("shares a tab with one session, finds it by the tab and lists it for the session, publishing every share", () => {
    expect(shares.share("page-a", "session-1", "Scout")).toBeNull();
    shares.share("page-b", "session-2", "Ada");

    expect(shares.find("page-a")?.session).toBe("session-1");
    expect(shares.find("page-c")).toBeNull();
    expect(shares.forSession("session-1").map(t => t.instance)).toEqual(["page-a"]);
    expect(shares.list().map(t => t.instance)).toEqual(["page-a", "page-b"]);
    expect(sent()).toEqual(new PageShares([new PageShare("page-a", "session-1", "Scout", []), new PageShare("page-b", "session-2", "Ada", [])]));
  });

  it("answers the share a new one replaces, whose allowed sites go with it", () => {
    shares.share("page-a", "session-1", "Scout");
    shares.allow(shareOf("page-a"), MAIL);

    const ended: TabShare | null = shares.share("page-a", "session-2", "Ada");

    expect(ended?.session).toBe("session-1");
    expect(shares.find("page-a")?.allows(MAIL)).toBe(false);
  });

  it("keeps a site the person allows for the share's life, and publishes it", () => {
    shares.share("page-a", "session-1", "Scout");
    const share: TabShare = shareOf("page-a");

    shares.allow(share, MAIL);

    expect(share.allows(MAIL)).toBe(true);
    expect(sent()?.shares[0]?.sites).toEqual([MAIL]);
  });

  it("ends a share and answers it, and answers null for a tab that isn't shared, publishing nothing then", () => {
    shares.share("page-a", "session-1", "Scout");

    expect(shares.end("page-a")?.instance).toBe("page-a");
    expect(sent()).toEqual(new PageShares([]));
    const count: number = published.length;
    expect(shares.end("page-a")).toBeNull();
    expect(published).toHaveLength(count);
  });

  it("ends every share of an ended session, and publishes only when one ended", () => {
    shares.share("page-a", "session-1", "Scout");
    shares.share("page-b", "session-1", "Scout");
    shares.share("page-c", "session-2", "Ada");

    expect(shares.endSession("session-1").map(t => t.instance)).toEqual(["page-a", "page-b"]);
    expect(shares.list().map(t => t.instance)).toEqual(["page-c"]);
    const count: number = published.length;
    expect(shares.endSession("session-1")).toEqual([]);
    expect(published).toHaveLength(count);
  });

  it("takes a site from every share that had it, answers those shares, and publishes only when one had it", () => {
    shares.share("page-a", "session-1", "Scout");
    shares.share("page-b", "session-2", "Ada");
    shares.allow(shareOf("page-a"), MAIL);

    expect(shares.forgetSite(MAIL).map(t => t.instance)).toEqual(["page-a"]);
    expect(shares.find("page-a")?.allows(MAIL)).toBe(false);
    const count: number = published.length;
    expect(shares.forgetSite(MAIL)).toEqual([]);
    expect(published).toHaveLength(count);
  });
});
