/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageShares } from "@noldova/browser.protocol";
import type { ToolCall, ToolSession } from "@noldova/desktop.runtime";

import { ShareRequestInvalidException } from "../exceptions/share-request-invalid.exception.ts";
import type { IShareTargetOptions } from "../interfaces/i-share-target-options.ts";
import type { IShareTargets } from "../interfaces/i-share-targets.ts";
import { Resources } from "../resources.ts";
import type { JsonObject } from "../types/json-value.ts";
import { ShareBinding } from "./share-binding.ts";
import { ShareTarget } from "./share-target.ts";
import { TabShare } from "./tab-share.ts";

// A tab has one live recipient. Session recipients alone appear on the original pageShares channel.
export class TabShares implements Disposable {
  private readonly shares: Map<string, TabShare> = new Map();
  private readonly targets: Map<string, ShareTarget> = new Map();
  private readonly bindings: Map<string, ShareBinding> = new Map();
  private readonly isSessionActive: (session: string) => boolean;
  private nextGeneration: number = 0;
  private readonly generations: Map<string, number> = new Map();
  private readonly publish: (payload: JsonObject) => void;
  private readonly stop: (instance: string, session: string | null) => void;
  private readonly invalidate: () => void;
  private closed: boolean = false;
  private sequence: number = 0;
  public readonly epoch: string = crypto.randomUUID();
  public readonly canShare: () => boolean;
  public readonly service: IShareTargets = { version: 1, register: options => this.register(options) };

  public constructor(publish: (payload: JsonObject) => void, canShare: () => boolean,
    stop: (instance: string, session: string | null) => void, invalidate: () => void, isSessionActive: (session: string) => boolean) {
    this.isSessionActive = isSessionActive;
    this.canShare = canShare;
    this.publish = publish;
    this.stop = stop;
    this.invalidate = invalidate;
  }

  public get revision(): number {
    return this.sequence;
  }

  public invalidateTab(instance: string): void {
    const ended = this.end(instance);
    if (Object.isNull(ended))
      this.advance(instance);
    else if (Object.isNull(ended.target))
      this.stop(instance, null);
    this.generations.delete(instance);
  }

  public generation(instance: string): number {
    const current = this.generations.get(instance);
    if (!Object.isUndefined(current))
      return current;
    const generation = this.nextGeneration++;
    this.generations.set(instance, generation);
    return generation;
  }

  public target(id: string): ShareTarget | undefined {
    return this.targets.get(id);
  }

  public find(instance: string): TabShare | null {
    return this.shares.get(instance) ?? null;
  }

  public list(): readonly TabShare[] {
    return [...this.shares.values()];
  }

  public forSession(session: string): readonly TabShare[] {
    return this.list().filter(t => t.session === session);
  }

  public bind(target: ShareTarget, session: ToolSession): void {
    const existing: ShareBinding | undefined = this.bindings.get(session.id);
    if (!this.isSessionActive(session.id) || session.bindings[Resources.targetBinding] !== target.targetId
      || (!Object.isUndefined(existing) && (existing.target !== target || existing.session !== session)))
      throw new ShareRequestInvalidException();
    if (Object.isUndefined(existing))
      this.bindings.set(session.id, new ShareBinding(session, target));
  }

  public unbind(target: ShareTarget, session: ToolSession): void {
    const binding: ShareBinding | undefined = this.bindings.get(session.id);
    if (binding?.session !== session || binding.target !== target)
      return;
    this.bindings.delete(session.id);
    for (const share of this.shares.values())
      if (share.target === target)
        this.stop(share.instance, session.id);
  }

  // Each bind has a separate identity, so unbinding and rebinding cannot revive queued work.
  public access(call: ToolCall, share: TabShare): TabShare | ShareBinding | null {
    if (!this.canShare() || this.find(share.instance) !== share)
      return null;
    if (Object.isNull(share.target))
      return share.session === call.session ? share : null;
    const binding: ShareBinding | undefined = this.bindings.get(call.session);
    return binding?.target === share.target && binding.session.bindings === call.bindings
      && call.bindings[Resources.targetBinding] === share.target.targetId && this.target(share.target.targetId) === share.target ? binding : null;
  }

  public share(instance: string, session: string, agentName: string): TabShare | null {
    const ended: TabShare | null = this.find(instance);
    if (!this.isSessionActive(session) || (!Object.isNull(ended) && !Object.isNull(ended.target)))
      throw new ShareRequestInvalidException();
    this.shares.set(instance, new TabShare(instance, session, agentName));
    this.advance(instance);
    this.send();
    return ended;
  }

  public select(instance: string, generation: number, id: string, label: string): TabShare {
    const target: ShareTarget | undefined = this.target(id);
    if (!this.canShare() || Object.isUndefined(target) || target.targetLabel !== label || this.generation(instance) !== generation)
      throw new ShareRequestInvalidException();
    const old: TabShare | null = this.find(instance);
    if (old?.target === target)
      return old;
    const share: TabShare = new TabShare(instance, target, label);
    this.shares.set(instance, share);
    this.advance(instance);
    if (!Object.isNull(old)) {
      this.stop(instance, null);
      if (Object.isNull(old.target))
        this.send();
      else
        old.target.notify();
    }
    target.notify();
    return share;
  }

  public stopDirect(instance: string, generation: number, session: unknown): JsonObject {
    if (!Object.isString(session) || !session)
      throw new ShareRequestInvalidException();
    if (this.find(instance)?.session !== session || this.generation(instance) !== generation)
      return { outcome: "stale", revision: this.revision };
    this.end(instance);
    this.stop(instance, null);
    return { outcome: "stopped", revision: this.revision };
  }

  public end(instance: string): TabShare | null {
    const ended: TabShare | null = this.find(instance);
    if (Object.isNull(ended))
      return null;
    this.shares.delete(instance);
    this.advance(instance);
    if (Object.isNull(ended.target))
      this.send();
    else {
      this.stop(instance, null);
      ended.target.notify();
    }
    return ended;
  }

  public endSession(session: string): readonly TabShare[] {
    const binding: ShareBinding | undefined = this.bindings.get(session);
    if (!Object.isUndefined(binding))
      this.unbind(binding.target, binding.session);
    const ended: readonly TabShare[] = this.forSession(session);
    for (const share of ended) {
      this.shares.delete(share.instance);
      this.advance(share.instance);
    }
    if (ended.length > 0)
      this.send();
    return ended;
  }

  public retire(target: ShareTarget): void {
    if (!this.targets.delete(target.targetId))
      return;
    for (const binding of this.bindings.values())
      if (binding.target === target)
        this.bindings.delete(binding.session.id);
    for (const share of this.list())
      if (share.target === target && this.find(share.instance) === share)
        this.end(share.instance);
  }

  public changed(target: ShareTarget): void {
    this.sequence++;
    this.invalidate();
    target.notify();
  }

  public allow(share: TabShare, origin: string): void {
    share.allow(origin);
    if (Object.isNull(share.target))
      this.send();
  }

  // The sites the person has to allow again in the tab's share before the agent reads one there.
  public disallow(instance: string, isSite: (origin: string) => boolean): void {
    const share: TabShare | null = this.find(instance);
    if (share?.disallow(isSite) === true && Object.isNull(share.target))
      this.send();
  }

  public toPayload(): JsonObject {
    return new PageShares(this.list().flatMap(t => t.toShare() ?? [])).toJson();
  }

  public [Symbol.dispose](): void {
    this.closed = true;
    for (const target of this.targets.values())
      target.dispose();
    this.shares.clear();
    this.generations.clear();
  }

  private register(options: IShareTargetOptions): ShareTarget {
    if (this.closed || !this.canShare())
      throw new ShareRequestInvalidException();
    const target: ShareTarget = new ShareTarget(this, options);
    this.targets.set(target.targetId, target);
    return target;
  }

  private advance(instance: string): void {
    this.sequence++;
    // Only a registered view can hold a snapshot. Direct grants may end before a view registers.
    const generation = this.nextGeneration++;
    if (this.generations.has(instance))
      this.generations.set(instance, generation);
    this.invalidate();
  }

  private send(): void {
    this.publish(this.toPayload());
  }
}
