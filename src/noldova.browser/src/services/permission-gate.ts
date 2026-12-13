/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IPermissionRequest, PermissionDecision, type PermissionOutcome, type ToolCall, ToolRisk } from "@noldova/desktop.runtime";

import type { CallFailureException } from "../exceptions/call-failure.exception.ts";
import { PermissionDeniedException } from "../exceptions/permission-denied.exception.ts";
import { PermissionWithdrawnException } from "../exceptions/permission-withdrawn.exception.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { ToolFailures } from "./tool-failures.ts";

export class PermissionGate {
  public static isAsking(risk: ToolRisk): boolean {
    return risk !== ToolRisk.Low;
  }

  // A stop of the page ends the wait at once, as the call's own abort does, though Noldova Desktop keeps the request open until the
  // person answers it or it expires, since only the call's abort withdraws it.
  public async askAsync(call: ToolCall, request: IPermissionRequest, progress: ActionProgress, stop: AbortSignal | null = null): Promise<void> {
    const outcome: PermissionOutcome = Object.isNull(stop) ? await call.requestPermissionAsync(request)
      : await PermissionGate.untilStoppedAsync(call, request, stop);
    if (call.signal.aborted)
      throw outcome.decision === PermissionDecision.Withdrawn ? new PermissionWithdrawnException() : ToolFailures.fromAbort(call.signal.reason);
    if (request.requiresPerson === true && (outcome.isRemembered || outcome.decision === PermissionDecision.AllowedAlways))
      throw new PermissionDeniedException();
    const refusal: CallFailureException | null = ToolFailures.fromDecision(outcome.decision);
    if (refusal !== null)
      throw refusal;
    progress.markGranted();
  }

  private static async untilStoppedAsync(call: ToolCall, request: IPermissionRequest, stop: AbortSignal): Promise<PermissionOutcome> {
    if (stop.aborted)
      throw ToolFailures.fromAbort(stop.reason);
    const stopped: PromiseWithResolvers<PermissionOutcome> = Promise.withResolvers<PermissionOutcome>();
    const end = (): void => stopped.reject(ToolFailures.fromAbort(stop.reason));
    stop.addEventListener("abort", end, { once: true });
    try {
      return await Promise.race([call.requestPermissionAsync(request), stopped.promise]);
    }
    finally {
      stop.removeEventListener("abort", end);
    }
  }
}
