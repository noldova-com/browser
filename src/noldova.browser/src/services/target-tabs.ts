/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewEventKind, type WebViewEvent, type WebViewInfo } from "@noldova/desktop.protocol";
import type { IRuntimeWebViews, RequestContext } from "@noldova/desktop.runtime";

import { ShareRequestInvalidException } from "../exceptions/share-request-invalid.exception.ts";
import type { PageHolders } from "../models/page-holders.ts";
import type { TabShare } from "../models/tab-share.ts";
import type { TabShares } from "../models/tab-shares.ts";
import { Resources } from "../resources.ts";
import type { JsonObject } from "../types/json-value.ts";
import { FrameTreeReader } from "./frame-tree.reader.ts";
import { JsonShapes } from "./json-shapes.ts";

// Only the window holding the open links document gets a generation and its current recipient.
export class TargetTabs {
  private readonly views: IRuntimeWebViews;
  private readonly holders: PageHolders;
  private readonly shares: TabShares;
  private readonly instances: Map<string, string> = new Map();
  private readonly addresses: Map<string, { origin: string } | null> = new Map();

  public constructor(views: IRuntimeWebViews, holders: PageHolders, shares: TabShares) {
    this.views = views;
    this.holders = holders;
    this.shares = shares;
  }

  public read(request: RequestContext): JsonObject {
    if (request.payload !== null)
      throw new ShareRequestInvalidException();
    const tabs: JsonObject[] = [];
    for (const view of this.views.list()) {
      const instance = view.pane.instance;
      if (instance === null || !this.eligible(view, instance, request))
        continue;
      this.instances.set(view.id, instance);
      const share = this.shares.find(instance);
      const recipient = share === null || share.target === null ? null : {
        kind: "target", shareId: share.shareId, targetId: share.target.targetId, targetLabel: share.agentName
      };
      tabs.push({ instance, generation: this.shares.generation(instance), recipient });
    }
    return { version: 1, epoch: this.shares.epoch, revision: this.shares.revision, tabs };
  }

  public change(request: RequestContext, stop: boolean): JsonObject {
    const input = request.payload;
    if (!JsonShapes.isObject(input))
      throw new ShareRequestInvalidException();
    const { version, epoch, instance, generation, targetId, targetLabel, shareId } = input;
    if (version !== 1 || epoch !== this.shares.epoch
      || typeof instance !== "string" || !Resources.instancePattern.test(instance)
      || typeof generation !== "number" || !Number.isSafeInteger(generation) || generation < 0)
      throw new ShareRequestInvalidException();
    const view = this.views.list().find(t => this.eligible(t, instance, request));
    if (view === undefined || this.instances.get(view.id) !== instance)
      throw new ShareRequestInvalidException();
    if (stop) {
      if (Object.keys(input).length !== 5 || typeof shareId !== "string" || !Resources.instancePattern.test(shareId))
        throw new ShareRequestInvalidException();
      const current = this.shares.find(instance);
      if (current?.target && current.shareId === shareId && this.shares.generation(instance) === generation)
        return { ...current.target.stop(current) };
      return { outcome: "stale", revision: this.shares.revision };
    }
    if (Object.keys(input).length !== 6 || typeof targetId !== "string" || !Resources.instancePattern.test(targetId)
      || typeof targetLabel !== "string" || targetLabel.length > Resources.maximumNameLength)
      throw new ShareRequestInvalidException();
    const share: TabShare = this.shares.select(instance, generation, targetId, targetLabel);
    void this.refreshHostAsync(view.id, share);
    return { shareId: share.shareId, generation: this.shares.generation(instance), revision: this.shares.revision };
  }

  public release(instance: string): void {
    let observed: boolean = false;
    for (const [view, tab] of this.instances)
      if (tab === instance) {
        this.instances.delete(view);
        this.addresses.delete(view);
        observed = true;
      }
    if (observed || this.shares.find(instance) !== null)
      this.shares.invalidateTab(instance);
  }

  public follow(event: WebViewEvent): void {
    if (event.kind === WebViewEventKind.Closed || event.kind === WebViewEventKind.Crashed) {
      const instance = this.instances.get(event.view);
      this.addresses.delete(event.view);
      this.instances.delete(event.view);
      if (instance !== undefined)
        this.shares.invalidateTab(instance);
      return;
    }
    if (event.kind !== WebViewEventKind.State)
      return;
    const address = event.details[Resources.addressField];
    const url = typeof address === "string" && event.details[Resources.loadingField] === false ? URL.parse(address) : null;
    this.addresses.set(event.view, url === null ? null : { origin: url.origin });
    const instance = this.instances.get(event.view);
    const share = instance === undefined ? null : this.shares.find(instance);
    if (share !== null)
      void this.refreshHostAsync(event.view, share);
  }

  // A committed address can still belong to an opaque document. Keep the Stop row neutral
  // until the current frame confirms its origin. Even a same-URL reload replaces the address object.
  private async refreshHostAsync(view: string, share: TabShare): Promise<void> {
    const address = this.addresses.get(view);
    const target = share.target;
    if (target === null)
      return;
    if (share.host !== null) {
      share.host = null;
      this.shares.changed(target);
    }
    if (address === null)
      return;
    let host: string;
    try {
      const reply = await this.views.relay.sendAsync(view, Resources.getFrameTreeMethod, {}, Resources.maximumTimeoutMilliseconds);
      if (!JsonShapes.isObject(reply))
        return;
      const frame = FrameTreeReader.read(reply);
      const url = URL.parse(frame.url);
      if (!frame.frameId || !frame.documentId || frame.failedUrl !== null || frame.origin === Resources.opaquePageOrigin
        || url?.origin !== frame.origin || (address !== undefined && address.origin !== frame.origin))
        return;
      host = url.host;
    }
    catch {
      // A closed view or malformed frame supplies no trustworthy host.
      return;
    }
    if (this.addresses.get(view) === address && this.shares.find(share.instance) === share) {
      share.host = host;
      this.shares.changed(target);
    }
  }

  private eligible(view: WebViewInfo, instance: string, request: RequestContext): boolean {
    return view.pane.name.text === Resources.pageDocument && view.pane.instance === instance
      && view.profileKey === Resources.linkProfile && this.holders.isHeldBy(instance, request);
  }
}
