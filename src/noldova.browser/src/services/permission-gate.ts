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

  // A stop of the page withdraws the request, so its card goes away and the next call on the page doesn't wait behind it.
  public async askAsync(call: ToolCall, request: IPermissionRequest, progress: ActionProgress, stop: AbortSignal | null = null): Promise<void> {
    PermissionGate.checkStop(stop);
    const outcome: PermissionOutcome = await call.requestPermissionAsync(request, stop ?? undefined);
    PermissionGate.checkStop(stop);
    if (call.signal.aborted)
      throw outcome.decision === PermissionDecision.Withdrawn ? new PermissionWithdrawnException() : ToolFailures.fromAbort(call.signal.reason);
    if (request.requiresPerson === true && (outcome.isRemembered || outcome.decision === PermissionDecision.AllowedAlways))
      throw new PermissionDeniedException();
    const refusal: CallFailureException | null = ToolFailures.fromDecision(outcome.decision);
    if (refusal !== null)
      throw refusal;
    progress.markGranted();
  }

  private static checkStop(stop: AbortSignal | null): void {
    if (stop?.aborted === true)
      throw ToolFailures.fromAbort(stop.reason);
  }
}
