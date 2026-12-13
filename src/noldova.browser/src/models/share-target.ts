/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolSession } from "@noldova/desktop.runtime";

import { ShareRequestInvalidException } from "../exceptions/share-request-invalid.exception.ts";
import type { IShareReference } from "../interfaces/i-share-reference.ts";
import type { IShareSnapshot } from "../interfaces/i-share-snapshot.ts";
import type { IShareStop } from "../interfaces/i-share-stop.ts";
import type { IShareTarget } from "../interfaces/i-share-target.ts";
import type { IShareTargetName } from "../interfaces/i-share-target-name.ts";
import type { IShareTargetOptions } from "../interfaces/i-share-target-options.ts";
import { Resources } from "../resources.ts";
import type { TabShares } from "./tab-shares.ts";

export class ShareTarget implements IShareTarget {
  private readonly listeners: Set<(snapshot: IShareSnapshot) => void> = new Set();
  private readonly registry: TabShares;
  private label: string;
  public readonly targetId: string = crypto.randomUUID();
  public readonly audienceNotice: string;

  public constructor(registry: TabShares, options: IShareTargetOptions) {
    this.registry = registry;
    this.label = ShareTarget.check(options.targetLabel, Resources.maximumNameLength);
    this.audienceNotice = ShareTarget.check(options.audienceNotice, Resources.maximumDetailLength);
  }

  public get targetLabel(): string {
    return this.label;
  }

  public rename(name: IShareTargetName): void {
    this.ensureActive();
    this.label = ShareTarget.check(name.targetLabel, Resources.maximumNameLength);
    this.registry.changed(this);
  }

  public bind(session: ToolSession): void {
    this.ensureActive();
    this.registry.bind(this, session);
  }

  public unbind(session: ToolSession): void {
    this.registry.unbind(this, session);
  }

  public read(): IShareSnapshot {
    return {
      epoch: this.registry.epoch,
      revision: this.registry.revision,
      shares: this.registry.list().filter(t => t.target === this).map(t => ({ instance: t.instance, shareId: t.shareId, host: t.host }))
    };
  }

  public subscribe(listener: (snapshot: IShareSnapshot) => void): () => void {
    this.ensureActive();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public stop(reference: IShareReference): IShareStop {
    const share = this.registry.find(reference.instance);
    if (share?.target !== this || share.shareId !== reference.shareId)
      return { outcome: "stale", revision: this.registry.revision };
    this.registry.end(reference.instance);
    return { outcome: "stopped", revision: this.registry.revision };
  }

  public dispose(): void {
    this.registry.retire(this);
    this.listeners.clear();
  }

  public notify(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(this.read());
      }
      catch {
        // A disconnected consumer must not prevent revocation or other listeners from receiving the snapshot.
        this.listeners.delete(listener);
      }
    }
  }

  private ensureActive(): void {
    if (this.registry.target(this.targetId) !== this)
      throw new ShareRequestInvalidException();
  }

  private static check(text: string, maximum: number): string {
    if (typeof text !== "string" || text.trim() === "" || text.length > maximum || Resources.targetTextControl.test(text))
      throw new ShareRequestInvalidException();
    return text;
  }
}
