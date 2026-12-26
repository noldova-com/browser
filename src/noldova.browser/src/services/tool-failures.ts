/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewFailureKind, type WebViewNavigation, WebViewNavigationKind } from "@noldova/desktop.protocol";
import { PermissionDecision, ToolAbortReason, type ToolFailure, WebViewFailureException } from "@noldova/desktop.runtime";

import { CallCancelledException } from "../exceptions/call-cancelled.exception.ts";
import { CallDeadlineReachedException } from "../exceptions/call-deadline-reached.exception.ts";
import { CallFailureException } from "../exceptions/call-failure.exception.ts";
import type { CallInterruptedException } from "../exceptions/call-interrupted.exception.ts";
import { CallRefusedException } from "../exceptions/call-refused.exception.ts";
import { CallStoppedException } from "../exceptions/call-stopped.exception.ts";
import { ClipboardRefusedException } from "../exceptions/clipboard-refused.exception.ts";
import { DevicesInUseException } from "../exceptions/devices-in-use.exception.ts";
import { FormNotSentException } from "../exceptions/form-not-sent.exception.ts";
import { HandedOverException } from "../exceptions/handed-over.exception.ts";
import { InternalFailureException } from "../exceptions/internal-failure.exception.ts";
import { LoadFailedException } from "../exceptions/load-failed.exception.ts";
import { ModuleSwitchedOffException } from "../exceptions/module-switched-off.exception.ts";
import { NameRefusedException } from "../exceptions/name-refused.exception.ts";
import { NavigationNotOpenedException } from "../exceptions/navigation-not-opened.exception.ts";
import { NavigationRefusedException } from "../exceptions/navigation-refused.exception.ts";
import { NoHistoryException } from "../exceptions/no-history.exception.ts";
import { OutcomeUncertainException } from "../exceptions/outcome-uncertain.exception.ts";
import { PageAnswerTimedOutException } from "../exceptions/page-answer-timed-out.exception.ts";
import { PageChangedAfterGrantException } from "../exceptions/page-changed-after-grant.exception.ts";
import { PageClosedException } from "../exceptions/page-closed.exception.ts";
import { PageCrashedException } from "../exceptions/page-crashed.exception.ts";
import { PageNotShowingException } from "../exceptions/page-not-showing.exception.ts";
import { PagePausedException } from "../exceptions/page-paused.exception.ts";
import { PermissionDeniedException } from "../exceptions/permission-denied.exception.ts";
import { PermissionExpiredException } from "../exceptions/permission-expired.exception.ts";
import { PermissionWithdrawnException } from "../exceptions/permission-withdrawn.exception.ts";
import { ProfileClearedException } from "../exceptions/profile-cleared.exception.ts";
import { ProtocolFailedException } from "../exceptions/protocol-failed.exception.ts";
import { ReplyTooLargeException } from "../exceptions/reply-too-large.exception.ts";
import { SessionEndedException } from "../exceptions/session-ended.exception.ts";
import { ShortcutRefusedException } from "../exceptions/shortcut-refused.exception.ts";
import { StaleReferenceException } from "../exceptions/stale-reference.exception.ts";
import { UnsavedPdfException } from "../exceptions/unsaved-pdf.exception.ts";
import { ViewClosedException } from "../exceptions/view-closed.exception.ts";
import { ViewsUnavailableException } from "../exceptions/views-unavailable.exception.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { Resources } from "../resources.ts";

export class ToolFailures {
  private static readonly ABORT_REASONS: ReadonlySet<unknown> = new Set<unknown>(Object.values(ToolAbortReason));

  public static fromAbort(reason: unknown, cause?: unknown): CallFailureException {
    return reason instanceof PageClosedException ? reason : ToolFailures.interrupted(ToolFailures.readKind(reason), cause);
  }

  public static interrupted(kind: ToolAbortReason, cause?: unknown): CallInterruptedException {
    switch (kind) {
      case ToolAbortReason.Stopped:
        return new CallStoppedException(cause);
      case ToolAbortReason.Cancelled:
        return new CallCancelledException(cause);
      case ToolAbortReason.SessionEnded:
        return new SessionEndedException(cause);
      case ToolAbortReason.SwitchedOff:
        return new ModuleSwitchedOffException(cause);
      case ToolAbortReason.DeadlineReached:
        return new CallDeadlineReachedException(cause);
    }
  }

  public static fromRelay(error: WebViewFailureException, isReferenced: boolean): CallFailureException {
    switch (error.failure.kind) {
      case WebViewFailureKind.NotOwned:
      case WebViewFailureKind.NotAllowed:
        return new CallRefusedException(error);
      case WebViewFailureKind.ShortcutRefused:
        return new ShortcutRefusedException(error);
      case WebViewFailureKind.ClipboardRefused:
        return new ClipboardRefusedException(error);
      case WebViewFailureKind.DevicesInUse:
        return new DevicesInUseException(error);
      case WebViewFailureKind.UnsavedPdf:
        return new UnsavedPdfException(error);
      case WebViewFailureKind.PagePaused:
        return new PagePausedException(error);
      case WebViewFailureKind.TimedOut:
        return new PageAnswerTimedOutException(error);
      case WebViewFailureKind.TooLarge:
        return new ReplyTooLargeException(error);
      case WebViewFailureKind.ViewClosed:
        return new ViewClosedException(error);
      case WebViewFailureKind.Crashed:
        return new PageCrashedException(error);
      case WebViewFailureKind.ProfileCleared:
        return new ProfileClearedException(error);
      case WebViewFailureKind.Unavailable:
        return new ViewsUnavailableException(error);
      case WebViewFailureKind.Protocol:
        if (error.failure.message === Resources.noNodeAtPoint)
          return new PageNotShowingException(error);
        return isReferenced && error.failure.message?.startsWith(Resources.missingNodePrefix) === true
          ? new StaleReferenceException(error)
          : new ProtocolFailedException(error);
    }
  }

  public static fromDecision(decision: PermissionDecision): CallFailureException | null {
    switch (decision) {
      case PermissionDecision.AllowedOnce:
      case PermissionDecision.AllowedAlways:
        return null;
      case PermissionDecision.Denied:
      case PermissionDecision.DeniedAlways:
        return new PermissionDeniedException();
      case PermissionDecision.TakenOver:
        return new HandedOverException();
      case PermissionDecision.Expired:
        return new PermissionExpiredException();
      case PermissionDecision.Withdrawn:
        return new PermissionWithdrawnException();
    }
  }

  // Noldova Desktop answers an agent's reload of a page that is still there with no history only when the page came from a sent form, which it
  // never sends again for an agent. A page that crashed gets the same answer, so the caller makes sure of the page first.
  public static fromNavigation(outcome: WebViewNavigation, isReload: boolean): CallFailureException | null {
    switch (outcome.kind) {
      case WebViewNavigationKind.Started:
        return null;
      case WebViewNavigationKind.Refused:
        return new NavigationRefusedException(outcome.origin);
      case WebViewNavigationKind.NoHistory:
        return isReload ? new FormNotSentException() : new NoHistoryException();
    }
  }

  public static toException(cause: unknown, isReferenced: boolean): CallFailureException {
    if (cause instanceof CallFailureException)
      return cause;
    if (cause instanceof WebViewFailureException)
      return ToolFailures.fromRelay(cause, isReferenced);
    if (ToolFailures.isAbortReason(cause))
      return ToolFailures.interrupted(cause);
    return new InternalFailureException(cause);
  }

  // Whether the failure comes from a view that had closed, however deep its cause lies.
  public static isViewClosed(error: unknown): boolean {
    return error instanceof WebViewFailureException ? error.failure.kind === WebViewFailureKind.ViewClosed
      : error instanceof CallFailureException && ToolFailures.isViewClosed(error.cause);
  }

  // Whether the call failed with none of the action's own input reaching the page: Noldova Desktop refuses a key that is one of the app's
  // shortcuts, and input that would paste, copy or cut, before the page gets it. A refused click has moved the pointer by then, and may have
  // scrolled the page, but it pressed nothing. A page can also replace an element as it takes the focus, as some search fields do, so an
  // element or page that changed when only the focus was sent got nothing either. A reload answered with no history started nothing.
  public static isNothingSent(cause: unknown, progress: ActionProgress): boolean {
    const plain: CallFailureException = ToolFailures.toException(cause, false);
    return plain instanceof ShortcutRefusedException || plain instanceof ClipboardRefusedException || progress.isRefused
      || (progress.isOnlyFocusSent && (plain instanceof StaleReferenceException || plain instanceof PageChangedAfterGrantException));
  }

  public static forCall(cause: unknown, progress: ActionProgress, isNonResumable: boolean): ToolFailure {
    const plain: CallFailureException = ToolFailures.toException(cause, false);
    if (isNonResumable && progress.isInputSent && !ToolFailures.isNothingSent(cause, progress))
      return new OutcomeUncertainException(plain.moduleCode ?? plain.reason, cause, ToolFailures.saysHowItEnded(plain) ? plain.message : null).toFailure();
    if (progress.isGranted && plain instanceof StaleReferenceException)
      return new PageChangedAfterGrantException(cause).toFailure();
    return plain.toFailure();
  }

  // Whether the failure says how a navigation ended without the page it named, that the page closed, or why Noldova Desktop refused a call,
  // which the uncertain outcome passes on, as the agent can't read it from the page.
  private static saysHowItEnded(plain: CallFailureException): boolean {
    return plain instanceof PageClosedException || plain instanceof NavigationRefusedException || plain instanceof NameRefusedException
      || plain instanceof NavigationNotOpenedException || plain instanceof LoadFailedException || (plain instanceof CallRefusedException && plain.isExplained);
  }

  private static readKind(reason: unknown): ToolAbortReason {
    return ToolFailures.isAbortReason(reason) ? reason : ToolAbortReason.Cancelled;
  }

  private static isAbortReason(reason: unknown): reason is ToolAbortReason {
    return ToolFailures.ABORT_REASONS.has(reason);
  }
}
