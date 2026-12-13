/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { describe, expect, it, vi } from "vitest";

import { TargetTab } from "../../../src/app/models/target-tab.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { WindowTargets } from "../../../src/app/services/window-targets.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const epoch = "6948e566-34c6-4a52-9098-9d694c150e2c";
const instance = "d545901d-0337-45ec-8172-643f2008623a";
const shareId = "d9aa3ec0-52b9-4014-9763-4031fc905682";
const targetId = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const recipient = { kind: "target", targetId, shareId, targetLabel: "Research" };
const tab = { instance, generation: 1, recipient };
const snapshot = { version: 1, epoch, revision: 1, tabs: [tab] };

describe("WindowTargets", () => {
  it("keeps the last confirmed selection when a replacement snapshot is malformed", async () => {
    const context = new WindowContext();
    const targets = new WindowTargets(context, () => undefined);
    let next: JsonValue = snapshot;
    context.answerRequest = () => Promise.resolve(next);
    expect(await targets.refreshAsync()).toBe(true);
    const previous = targets.tabs();
    const malformed: JsonValue[] = [null, { ...snapshot, version: 2 }, { ...snapshot, epoch: "retired" }, { ...snapshot, revision: -1 },
      { ...snapshot, tabs: false }, { ...snapshot, tabs: [tab, tab] }, { ...snapshot, tabs: [null] },
      { ...snapshot, tabs: [{ ...tab, generation: 1.5 }] }, { ...snapshot, tabs: [{ ...tab, instance: "unknown" }] },
      { ...snapshot, tabs: [{ ...tab, recipient: { ...recipient, kind: "session" } }] },
      { ...snapshot, tabs: [{ ...tab, recipient: { ...recipient, targetLabel: " " } }] }];
    for (next of malformed) {
      expect(await targets.refreshAsync()).toBe(false);
      expect(targets.tabs()).toBe(previous);
    }
    expect(context.logs).toHaveLength(malformed.length);
    targets.close();
  });

  it("coalesces changes and drops superseded successes and failures, including across a restart", async () => {
    const context = new WindowContext();
    const applied: number[] = [];
    const targets = new WindowTargets(context, () => applied.push(targets.tabs().size));
    const first = Promise.withResolvers<JsonValue>();
    const second = Promise.withResolvers<JsonValue>();
    const started = Promise.withResolvers<void>();
    let reads = 0;
    context.answerRequest = () => {
      reads++;
      if (reads === 1)
        return first.promise;
      if (reads === 2) {
        started.resolve();
        return second.promise;
      }
      return Promise.resolve({ ...snapshot, epoch: targetId, revision: 0, tabs: [] });
    };
    const waiting = targets.refreshAsync();
    context.emit(BrowserEvents.targetSharesChanged, { version: 1, epoch, revision: 2 });
    context.emit(BrowserEvents.targetSharesChanged, { version: 1, epoch, revision: 3 });
    first.resolve(snapshot);
    await started.promise;
    context.emit(BrowserEvents.targetSharesChanged, { version: 1, epoch: targetId, revision: 0 });
    second.reject(new Error("Old connection"));
    expect(await waiting).toBe(true);
    expect([reads, applied, context.logs]).toEqual([3, [0], []]);
    targets.close();
  });

  it("ignores a pending read after the window part closes", async () => {
    const context = new WindowContext();
    const targets = new WindowTargets(context, () => expect.fail("Applied after close"));
    context.answerRequest = () => Promise.resolve(snapshot);
    const pending = targets.refreshAsync();
    targets.close();
    expect(await pending).toBe(false);
    expect(targets.tabs().size).toBe(0);
  });

  for (const cached of [true, false]) {
    it(`retries a stale bar Stop for the same session with a ${cached ? "cached" : "late"} snapshot`, async () => {
      const context = new WindowContext();
      const pages = new Pages(context);
      let generation = 1;
      const answer = context.answerRequest;
      context.answerRequest = (method, parameters) => {
        if (method === BrowserMethods.readTargetShares)
          return Promise.resolve(WindowContext.directTab(instance, generation));
        if (method === BrowserMethods.stopTargetShare && generation === 1)
          return Promise.resolve({ outcome: "stale", revision: ++generation });
        return answer(method, parameters);
      };
      if (cached)
        await pages.targets.refreshAsync();
      context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "one", agentName: "Scout", sites: [] }] });
      const shown = pages.shares().get(instance) ?? null;
      expect(await pages.stopSharingAsync(instance, shown)).toBe(true);
      context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "two", agentName: "Scout", sites: [] }] });
      expect(await pages.stopSharingAsync(instance, shown)).toBe(false);
      expect(context.requests.filter(t => t.method === BrowserMethods.stopTargetShare).map(t => t.parameters))
        .toMatchObject([{ generation: 1, session: "one" }, { generation: 2, session: "one" }]);
      pages.close();
    });
  }

  it("reports a failed snapshot or missing tab without sending a Stop", async () => {
    const context = new WindowContext();
    const pages = new Pages(context);
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "one", agentName: "Scout", sites: [] }] });
    const shown = pages.shares().get(instance) ?? null;
    context.answerRequest = () => Promise.resolve(null);
    expect(await pages.stopSharingAsync(instance, shown)).toBe(false);
    context.answerRequest = () => Promise.resolve({ ...snapshot, tabs: [] });
    expect(await pages.stopSharingAsync(instance, shown)).toBe(false);
    expect(context.requests.some(t => t.method === BrowserMethods.stopTargetShare)).toBe(false);
    pages.close();
  });

  for (const replacement of [true, false]) {
    it(`reports a stale bar Stop when the recipient ${replacement ? "was replaced" : "remains stale"}`, async () => {
      const context = new WindowContext();
      const pages = new Pages(context);
      context.answerRequest = () => Promise.resolve(snapshot);
      await pages.targets.refreshAsync();
      const shown = pages.targets.tabs().get(instance)?.recipient ?? null;
      const next = { ...tab, generation: 2, recipient: { ...recipient, shareId: replacement ? targetId : shareId } };
      context.answerRequest = method => Promise.resolve(method === BrowserMethods.readTargetShares
        ? { ...snapshot, revision: 2, tabs: [next] } : { outcome: "stale", revision: 2 });
      expect(await pages.stopSharingAsync(instance, shown)).toBe(false);
      expect(context.requests.filter(t => t.method === BrowserMethods.stopTargetShare)).toHaveLength(replacement ? 1 : 2);
      pages.close();
    });
  }

  it("refreshes after a failed selection or Stop and keeps the recipient until removal is confirmed", async () => {
    const context = new WindowContext();
    const pages = new Pages(context);
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method === BrowserMethods.readTargetShares)
        return Promise.resolve(snapshot);
      if (method === BrowserMethods.sharePageWithTarget || method === BrowserMethods.stopTargetShare)
        return Promise.reject(new Error("Disconnected"));
      return answer(method, parameters);
    };
    await pages.targets.refreshAsync();
    await pages.changeTargetAsync(new TargetTab(epoch, tab), { targetId, targetLabel: "Research" });

    expect(await pages.stopSharingAsync(instance, pages.targets.tabs().get(instance)?.recipient ?? null)).toBe(false);
    await vi.waitFor(() => expect(context.logs).toHaveLength(2));
    expect(context.requests.filter(t => t.method === BrowserMethods.stopTargetShare).map(t => t.parameters))
      .toEqual([{ version: 1, epoch, instance, generation: 1, shareId }]);
    expect(pages.targets.tabs().get(instance)?.recipient?.shareId).toBe(shareId);
    pages.close();
  });
});
