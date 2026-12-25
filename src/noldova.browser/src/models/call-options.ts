/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ActionProgress } from "./action-progress.ts";

// The call's deadline moves later while the person answers a request, so it is read each time it is needed.
export class CallOptions {
  private readonly readDeadline: () => number;
  public readonly signal: AbortSignal;
  public readonly maximumReplyBytes: number;
  public readonly isReferenced: boolean;
  public readonly progress: ActionProgress;

  public constructor(signal: AbortSignal, deadline: number | (() => number), maximumReplyBytes: number, isReferenced: boolean, progress: ActionProgress) {
    this.readDeadline = Object.isNumber(deadline) ? () => deadline : deadline;
    this.signal = signal;
    this.maximumReplyBytes = maximumReplyBytes;
    this.isReferenced = isReferenced;
    this.progress = progress;
  }

  public get deadline(): number {
    return this.readDeadline();
  }

  public withSignal(signal: AbortSignal): CallOptions {
    return new CallOptions(signal, this.readDeadline, this.maximumReplyBytes, this.isReferenced, this.progress);
  }

  public withDeadline(deadline: number): CallOptions {
    return new CallOptions(this.signal, deadline, this.maximumReplyBytes, this.isReferenced, this.progress);
  }

  public withMaximumReplyBytes(maximumReplyBytes: number): CallOptions {
    return new CallOptions(this.signal, this.readDeadline, maximumReplyBytes, this.isReferenced, this.progress);
  }

  public withProgress(progress: ActionProgress): CallOptions {
    return new CallOptions(this.signal, this.readDeadline, this.maximumReplyBytes, this.isReferenced, progress);
  }
}
