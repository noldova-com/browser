/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewEventKind, type WebViewEvent, type WebViewInfo } from "@noldova/desktop.protocol";
import { type IModuleLog, type IRuntimeWebViews, type RequestContext, WebViewFailureException } from "@noldova/desktop.runtime";

import { MalformedReplyException } from "../exceptions/malformed-reply.exception.ts";
import { ShareRequestInvalidException } from "../exceptions/share-request-invalid.exception.ts";
import { ObservedAddress } from "../models/observed-address.ts";
import type { PageHolders } from "../models/page-holders.ts";
import type { TabShare } from "../models/tab-share.ts";
import type { TabShares } from "../models/tab-shares.ts";
import { Resources } from "../resources.ts";
import type { JsonObject } from "../types/json-value.ts";
import { FrameTreeReader } from "./frame-tree.reader.ts";
import { JsonShapes } from "./json-shapes.ts";

// Only the window holding the open links document gets a generation and its current recipient.
export class TargetTabs {
  private readonly log: IModuleLog;
  private readonly views: IRuntimeWebViews;
  private readonly holders: PageHolders;
  private readonly shares: TabShares;
  private readonly takenBack: (instance: string) => void;
  private readonly instances: Map<string, string> = new Map();
  private readonly addresses: Map<string, ObservedAddress | null> = new Map();

  // Taken back hears each tab whose share the person ended or gave to another recipient.
  public constructor(views: IRuntimeWebViews, holders: PageHolders, shares: TabShares, takenBack: (instance: string) => void, log: IModuleLog) {
    this.takenBack = takenBack;
    this.log = log;
    this.views = views;
    this.holders = holders;
    this.shares = shares;
  }

  public read(request: RequestContext): JsonObject {
    if (!Object.isNull(request.payload))
      throw new ShareRequestInvalidException();
    const tabs: JsonObject[] = [];
    for (const view of this.views.list()) {
      const instance = view.pane.instance;
      if (Object.isNull(instance) || !this.eligible(view, instance, request))
        continue;
      this.instances.set(view.id, instance);
      const share = this.shares.find(instance);
      const recipient = Object.isNull(share) || Object.isNull(share.target) ? null : {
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
    const { version, epoch, instance, generation } = input;
    if (version !== 1 || epoch !== this.shares.epoch
      || !Object.isString(instance) || !Resources.instancePattern.test(instance)
      || !Object.isNumber(generation) || !Number.isSafeInteger(generation) || generation < 0)
      throw new ShareRequestInvalidException();
    const view = this.views.list().find(t => this.eligible(t, instance, request));
    if (Object.isUndefined(view) || this.instances.get(view.id) !== instance)
      throw new ShareRequestInvalidException();
    const before: TabShare | null = this.shares.find(instance);
    const answer: JsonObject = stop ? this.stop(input, instance, generation) : this.select(input, view.id, instance, generation);
    if (!Object.isNull(before) && this.shares.find(instance) !== before)
      this.takenBack(instance);
    return answer;
  }

  public release(instance: string): void {
    let observed: boolean = false;
    for (const [view, tab] of this.instances)
      if (tab === instance) {
        this.instances.delete(view);
        this.addresses.delete(view);
        observed = true;
      }
    if (observed || !Object.isNull(this.shares.find(instance)))
      this.shares.invalidateTab(instance);
  }

  public follow(event: WebViewEvent): void {
    if (event.kind === WebViewEventKind.Closed || event.kind === WebViewEventKind.Crashed) {
      const instance = this.instances.get(event.view);
      this.addresses.delete(event.view);
      this.instances.delete(event.view);
      if (!Object.isUndefined(instance))
        this.shares.invalidateTab(instance);
      return;
    }
    if (event.kind !== WebViewEventKind.State)
      return;
    const address = event.details[Resources.addressField];
    const url = Object.isString(address) && event.details[Resources.loadingField] === false ? URL.parse(address) : null;
    this.addresses.set(event.view, Object.isNull(url) ? null : new ObservedAddress(url.origin));
    const instance = this.instances.get(event.view);
    const share = Object.isUndefined(instance) ? null : this.shares.find(instance);
    if (!Object.isNull(share))
      this.refreshHost(event.view, share);
  }

  private stop(input: JsonObject, instance: string, generation: number): JsonObject {
    const { shareId } = input;
    if (Object.keys(input).length !== 5)
      throw new ShareRequestInvalidException();
    if ("session" in input)
      return this.shares.stopDirect(instance, generation, input["session"]);
    if (!Object.isString(shareId) || !Resources.instancePattern.test(shareId))
      throw new ShareRequestInvalidException();
    const current = this.shares.find(instance);
    if (current?.target && current.shareId === shareId && this.shares.generation(instance) === generation)
      return { ...current.target.stop(current) };
    return { outcome: "stale", revision: this.shares.revision };
  }

  private select(input: JsonObject, view: string, instance: string, generation: number): JsonObject {
    const { targetId, targetLabel } = input;
    if (Object.keys(input).length !== 6 || !Object.isString(targetId) || !Resources.instancePattern.test(targetId)
      || !Object.isString(targetLabel) || targetLabel.length > Resources.maximumNameLength)
      throw new ShareRequestInvalidException();
    const share: TabShare = this.shares.select(instance, generation, targetId, targetLabel);
    this.refreshHost(view, share);
    return { shareId: share.shareId, generation: this.shares.generation(instance), revision: this.shares.revision };
  }

  private refreshHost(view: string, share: TabShare): void {
    this.refreshHostAsync(view, share).catch((error: unknown) => this.log.write(Resources.formatShareHostFailure(error)));
  }

  // A committed address can still belong to an opaque document. Keep the Stop row neutral
  // until the current frame confirms its origin. Even a same-URL reload replaces the address object.
  private async refreshHostAsync(view: string, share: TabShare): Promise<void> {
    const address = this.addresses.get(view);
    const target = share.target;
    if (Object.isNull(target))
      return;
    if (!Object.isNull(share.host)) {
      share.host = null;
      this.shares.changed(target);
    }
    if (Object.isNull(address))
      return;
    let host: string;
    try {
      const reply = await this.views.relay.sendAsync(view, Resources.getFrameTreeMethod, {}, Resources.maximumTimeoutMilliseconds);
      if (!JsonShapes.isObject(reply))
        return;
      const frame = FrameTreeReader.read(reply);
      const url = URL.parse(frame.url);
      if (!frame.frameId || !frame.documentId || !Object.isNull(frame.failedUrl) || frame.origin === Resources.opaquePageOrigin
        || url?.origin !== frame.origin || (!Object.isUndefined(address) && address.origin !== frame.origin))
        return;
      host = url.host;
    }
    catch (error) {
      if (!(error instanceof WebViewFailureException || error instanceof MalformedReplyException))
        throw error;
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
