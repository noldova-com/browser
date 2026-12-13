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
import { ShareRequestInvalidException } from "../../src/exceptions/share-request-invalid.exception.ts";
import type { IShareTarget } from "../../src/interfaces/i-share-target.ts";
import { TabShares } from "../../src/models/tab-shares.ts";
import type { JsonObject } from "../../src/types/json-value.ts";

const MAIL: string = "https://mail.example.com";

describe("TabShares", () => {
  let published: JsonObject[];
  let shares: TabShares;

  beforeEach(() => {
    published = [];
    shares = new TabShares(t => published.push(t), () => true, () => undefined, () => undefined, () => true);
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

  it("rejects missing or misleading recipient text and an unsupported host", () => {
    for (const text of ["", "  ", "name\nother", "name\u202e", "a".repeat(2001)]) {
      expect(() => shares.service.register({ targetLabel: text, audienceNotice: "All members" })).toThrow(ShareRequestInvalidException);
      expect(() => shares.service.register({ targetLabel: "Group", audienceNotice: text })).toThrow(ShareRequestInvalidException);
    }
    const unsupported: TabShares = new TabShares(() => undefined, () => false, () => undefined, () => undefined, () => true);
    expect(() => unsupported.service.register({ targetLabel: "Group", audienceNotice: "All members" })).toThrow(ShareRequestInvalidException);
  });

  it("retires old selections even for an unshared tab and isolates a disconnected listener", () => {
    const target = shares.service.register({ targetLabel: "Group", audienceNotice: "All members" });
    let calls = 0;
    target.subscribe(() => {
      calls++;
      throw new Error("Disconnected");
    });
    shares.invalidateTab("page-a");
    expect(() => shares.select("page-a", 0, target.targetId, "Group")).toThrow(ShareRequestInvalidException);
    shares.select("page-a", 1, target.targetId, "Group");
    shares.invalidateTab("page-a");
    expect(calls).toBe(1);
    expect(target.read().shares).toEqual([]);
  });

  it("assigns fresh generations through repeated tab turnover", () => {
    const target = shares.service.register({ targetLabel: "Group", audienceNotice: "All members" });
    const first = shares.generation("page-a");
    for (let index = 0; index < 100; index++) {
      shares.endSession(`unrelated-${index}`);
      shares.invalidateTab("page-a");
      const next = shares.generation("page-a");
      expect(next).toBeGreaterThan(first);
      expect(shares.generation("page-a")).toBe(next);
    }
    expect(() => shares.select("page-a", first, target.targetId, "Group")).toThrow(ShareRequestInvalidException);
  });

  it("checks the generation on transfer and never lets an old Stop remove a replacement with the same name", () => {
    const first: IShareTarget = shares.service.register({ targetLabel: "Group", audienceNotice: "All members" });
    const next: IShareTarget = shares.service.register({ targetLabel: "Group", audienceNotice: "Other members" });
    expect(first.targetId).not.toBe(next.targetId);
    shares.share("page-a", "session-1", "Scout");
    const generation: number = shares.generation("page-a");
    expect(() => shares.select("page-a", generation, first.targetId, "Old name")).toThrow(ShareRequestInvalidException);
    const old: TabShare = shares.select("page-a", generation, first.targetId, "Group");
    shares.allow(old, MAIL);
    expect(sent()).toEqual(new PageShares([]));
    expect(() => shares.select("page-a", generation, next.targetId, "Group")).toThrow(ShareRequestInvalidException);
    expect(shares.select("page-a", shares.generation("page-a"), first.targetId, "Group")).toBe(old);
    const replacement: TabShare = shares.select("page-a", shares.generation("page-a"), next.targetId, "Group");
    expect(replacement.allows(MAIL)).toBe(false);
    expect(first.stop(old).outcome).toBe("stale");
    expect(next.stop(old).outcome).toBe("stale");
    expect(next.stop(replacement).outcome).toBe("stopped");
    expect(next.stop(replacement).outcome).toBe("stale");
    expect(() => shares.select("page-a", generation, first.targetId, "Group")).toThrow(ShareRequestInvalidException);
    first.dispose();
    first.dispose();
    expect(() => first.rename({ targetLabel: "Retired" })).toThrow(ShareRequestInvalidException);
  });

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

  it("requires a new approval after the same session shares the tab again", () => {
    shares.share("page-a", "session-1", "Scout");
    shares.allow(shareOf("page-a"), MAIL);
    shares.end("page-a");
    shares.share("page-a", "session-1", "Scout");

    expect(shareOf("page-a").allows(MAIL)).toBe(false);
  });
});
