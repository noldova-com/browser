/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AddressKind, AddressKinds, PageAction, PageRefusal, PageRefusalCause, type TypedAddressAllowed, TypedAddressAnswerKind, type TypedAddressRefused, TypedAddressRequest } from "@noldova/browser.protocol";
import { WebViewAction, type WebViewEvent, WebViewEventKind, type WebViewNavigation, WebViewNavigationKind } from "@noldova/desktop.protocol";
import { type IPermissionDetail, type IToolDescriptor, PermissionOption, type ToolCall, ToolContent, type ToolResult,
  ToolRisk } from "@noldova/desktop.runtime";

import { AddressRefusedException } from "../exceptions/address-refused.exception.ts";
import { ArgumentNotOneOfException } from "../exceptions/argument-not-one-of.exception.ts";
import { CallDeniedException } from "../exceptions/call-denied.exception.ts";
import type { CallFailureException } from "../exceptions/call-failure.exception.ts";
import { LandedElsewhereException } from "../exceptions/landed-elsewhere.exception.ts";
import { LoadFailedException } from "../exceptions/load-failed.exception.ts";
import { NameRefusedException } from "../exceptions/name-refused.exception.ts";
import { NavigationNotOpenedException } from "../exceptions/navigation-not-opened.exception.ts";
import { NavigationRefusedException } from "../exceptions/navigation-refused.exception.ts";
import { PageChangedAfterGrantException } from "../exceptions/page-changed-after-grant.exception.ts";
import type { IBrowserTool } from "../interfaces/i-browser-tool.ts";
import { ActionMove } from "../models/action-move.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import type { CallOptions } from "../models/call-options.ts";
import type { FrameFacts } from "../models/frame-facts.ts";
import type { HistoryTarget } from "../models/history-target.ts";
import { LeftPage } from "../models/left-page.ts";
import type { NavigationMove } from "../models/navigation-move.ts";
import type { OriginPage } from "../models/origin-page.ts";
import type { PageActivity } from "../models/page-activity.ts";
import type { SessionPage } from "../models/session-page.ts";
import { ShownPage } from "../models/shown-page.ts";
import { ToolDescriptors } from "../models/tool-descriptors.ts";
import { ToolKit } from "../models/tool-kit.ts";
import { UrlMove } from "../models/url-move.ts";
import { Resources } from "../resources.ts";
import { InputValidator } from "../services/input.validator.ts";
import { LoadWaiter } from "../services/load-waiter.ts";
import { PermissionCards } from "../services/permission-cards.ts";
import { ToolFailures } from "../services/tool-failures.ts";
import { ToolResults } from "../services/tool-results.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";

export class NavigateTool implements IBrowserTool {
  private static readonly ACTIONS: ReadonlyMap<string, WebViewAction> = new Map([
    [Resources.backAction, WebViewAction.Back], [Resources.forwardAction, WebViewAction.Forward], [Resources.reloadAction, WebViewAction.Reload]
  ]);
  private readonly kit: ToolKit;
  public readonly descriptor: IToolDescriptor = ToolDescriptors.navigate;

  public constructor(kit: ToolKit) {
    this.kit = kit;
  }

  public async callAsync(call: ToolCall, progress: ActionProgress): Promise<ToolResult> {
    const input: JsonObject = InputValidator.readObject(call.arguments);
    const move: NavigationMove = InputValidator.readExactlyOne(input, ToolDescriptors.navigateChoices) === Resources.urlField
      ? new UrlMove(InputValidator.readUrl(input, Resources.urlField))
      : new ActionMove(NavigateTool.readAction(input));
    const page: SessionPage = this.kit.pages.find(call);
    return this.kit.actAsync(call, page, PageAction.Navigating, async activity => {
      const options: CallOptions = ToolKit.optionsFor(activity, call, progress, false);
      // A navigation pending in the page says its events are on, and the enable would wait for its next document.
      if (!this.kit.navigations.isPending(page.viewId))
        await this.kit.calls.sendAsync(page.viewId, Resources.enableMethod, {}, options);
      const left: LeftPage = await this.kit.readLeftAsync(call, page, options);
      const { frame }: LeftPage = left;
      const target: HistoryTarget = await move.readTargetAsync(this.kit.calls, page.viewId, frame, options);
      if (page.isShared && Object.isNull(left.load) && (frame.origin === Resources.opaquePageOrigin || !frame.documentId || !frame.frameId || !Object.isNull(frame.failedUrl)))
        throw new PageChangedAfterGrantException();
      await this.askAsync(activity, call, page, left, target.url, progress);
      await this.kit.confirmLeftAsync(page.viewId, left, options);
      if (!Object.isNull(target.index)) {
        const now: HistoryTarget = await move.readTargetAsync(this.kit.calls, page.viewId, frame, options);
        if (now.index !== target.index || now.url !== target.url)
          throw new PageChangedAfterGrantException();
      }

      if (page.isShared && (!await this.kit.isLeavingAsync(page.viewId, left, options) || activity.signal.aborted))
        throw new PageChangedAfterGrantException();
      const loads: LoadWaiter = new LoadWaiter(this.kit.webViews.relay, page.viewId, move.readWithinDocument(frame, target), frame.frameId, true);
      const refusals: NavigationRefusedException[] = [];
      const refusedAddresses: string[] = [];
      // Each main-frame load that failed during the call, by its address, the latest for each.
      const failures: Map<string, LoadFailedException> = new Map<string, LoadFailedException>();
      let lastFailure: LoadFailedException | null = null;
      const stopView: () => void = this.kit.webViews.onViewEvent((event: WebViewEvent) => {
        if (event.view === page.viewId && event.kind === WebViewEventKind.LoadFailed) {
          lastFailure = new LoadFailedException(NavigateTool.readEngineError(event.details[Resources.descriptionField]));
          failures.set(String(event.details[Resources.addressField]), lastFailure);
        }
        if (event.view !== page.viewId || event.kind !== WebViewEventKind.NavigationRefused)
          return;
        refusals.push(new NavigationRefusedException(String(event.details[Resources.originField])));
        refusedAddresses.push(String(event.details[Resources.addressField]));
        loads.end();
      });
      let isLoaded: boolean;
      try {
        progress.markInputSent();
        this.kit.expectLoad(call, page, target.url);
        const outcome: WebViewNavigation = await move.goAsync(this.kit.webViews, page.viewId);
        const isReload: boolean = move instanceof ActionMove && move.action === WebViewAction.Reload;
        // A page that crashed since its last read gets the same answer as one that came from a form, and fails this read instead.
        if (isReload && outcome.kind === WebViewNavigationKind.NoHistory) {
          progress.markRefused();
          if (!(await this.kit.readFrameAsync(page.viewId, options)).matchesDocument(frame))
            throw new PageChangedAfterGrantException();
        }
        const refusal: CallFailureException | null = ToolFailures.fromNavigation(outcome, isReload);
        if (!Object.isNull(refusal))
          throw await this.explainAsync(refusal, activity, page, target.url);
        isLoaded = await loads.waitAsync(call.deadline - Resources.readMarginMilliseconds, activity.signal);
      }
      finally {
        this.kit.navigations.expect(page.viewId, null);
        stopView();
        loads[Symbol.dispose]();
      }
      const refusal: NavigationRefusedException | undefined = refusals[0];
      if (!Object.isUndefined(refusal))
        throw await this.explainAsync(refusal, activity, page, `${refusedAddresses[0]}`);
      if (loads.isWithoutDocument)
        throw new NavigationNotOpenedException();

      // While the main frame waits for the next document's answer, every call the page answers waits too, so the page still shown is
      // read without asking it.
      if (!isLoaded) {
        if (page.isShared)
          return ToolResults.status(Resources.stillLoading);
        const shown: OriginPage = await this.kit.readShownPageAsync(page.viewId, options);
        const isLeft: boolean = shown.page.url === frame.url && target.url !== frame.url;
        return ToolResults.page(shown.origin, [ToolContent.fromText(Resources.formatNavigated(shown.page.url, shown.page.title), shown.origin),
          ToolContent.fromText(isLeft ? Resources.formatStillOpening(target.url) : Resources.stillLoading, null)], shown.page);
      }
      const now: FrameFacts = await this.kit.readFrameAsync(page.viewId, options);
      if (page.isShared && (now.origin === Resources.opaquePageOrigin || !now.documentId || !now.frameId || !Object.isNull(now.failedUrl)))
        throw new LandedElsewhereException();
      if (!await move.isLandedAsync(this.kit.calls, page.viewId, frame, target, now, options))
        throw new LandedElsewhereException();
      // A load the left page still had going can fail during the call too, so the move's own failure is the one at the address that failed.
      if (!Object.isNull(now.failedUrl))
        throw NavigateTool.failureAt(failures, now.failedUrl, lastFailure);
      // A shared tab that a redirect took to another site asks for that site before its title is read.
      if (page.isShared)
        await this.kit.allowSiteAsync(activity, call, page, now.origin, now.url, null, new LeftPage(now));
      const title: string = await this.kit.readTitleOfAsync(page.viewId, now.documentId, options);
      if (page.isShared)
        await this.kit.confirmSharedFrameAsync(call, page, now, options);
      return ToolResults.page(now.origin, [ToolContent.fromText(Resources.formatNavigated(now.url, title), now.origin),
        ...now.isPdf ? [ToolContent.fromText(Resources.pagePdf, null)] : []], new ShownPage(now.url, title));
    });
  }

  // Noldova Desktop refuses a site the page may open only for its name: it wasn't found, or it leads to this computer or its network. A name
  // is looked up only after the person allowed the site.
  private async explainAsync(refusal: CallFailureException, activity: PageActivity, page: SessionPage, address: string): Promise<CallFailureException> {
    if (!(refusal instanceof NavigationRefusedException) || Object.isNull(refusal.origin) || !this.isNamed(address, refusal.origin)
      || !await this.kit.origins.opensAsync(page.viewId, page.profileKey, refusal.origin))
      return refusal;
    activity.refuse(new PageRefusal(address, refusal.origin, PageRefusalCause.Name));
    return new NameRefusedException();
  }

  // Whether the address is one Browser opens and its site has a name to look up, which an address number or this computer's own name isn't.
  private isNamed(address: string, origin: string): boolean {
    const judged: TypedAddressAllowed | TypedAddressRefused = this.kit.origins.judge(address);
    if (judged.kind === TypedAddressAnswerKind.Refused || judged.origin !== origin)
      return false;
    const { hostname }: URL = new URL(origin);
    return AddressKinds.ofHost(hostname) === AddressKind.Public && !Resources.addressNumberPattern.test(hostname);
  }

  private static failureAt(failures: ReadonlyMap<string, LoadFailedException>, address: string, last: LoadFailedException | null): LoadFailedException {
    const failure: LoadFailedException | undefined = failures.get(address);
    if (!Object.isUndefined(failure))
      return failure;
    return Object.isNull(last) ? new LoadFailedException(null) : last;
  }

  // The engine's own name for the failure, such as ERR_CONNECTION_REFUSED, and nothing a page could have written.
  private static readEngineError(description: JsonValue | undefined): string | null {
    return Object.isString(description) && Resources.engineErrorPattern.test(description) ? description : null;
  }

  private static readAction(input: JsonObject): WebViewAction {
    const action: WebViewAction | undefined = NavigateTool.ACTIONS.get(InputValidator.readText(input, Resources.actionField, BrowserLimits.maximumUrlLength));
    if (Object.isUndefined(action))
      throw new ArgumentNotOneOfException(Resources.actionField, [...NavigateTool.ACTIONS.keys()]);
    return action;
  }

  private async askAsync(activity: PageActivity, call: ToolCall, page: SessionPage, left: LeftPage, target: string, progress: ActionProgress): Promise<void> {
    const details: readonly IPermissionDetail[] = [...PermissionCards.move(left.frame.address, target), ...Object.isNull(left.load) ? [] : [PermissionCards.loading(left.load.url)]];
    if (target === Resources.blank) {
      await this.kit.askAsync(activity, call, ToolKit.request(Resources.navigateAction, Resources.formatOpenTitle(target), target, details, ToolRisk.Low, ToolKit.lowRiskOptions), progress);
      return;
    }
    const judged: TypedAddressAllowed | TypedAddressRefused = this.kit.origins.judge(target);
    if (judged.kind === TypedAddressAnswerKind.Refused)
      throw new AddressRefusedException(judged.reason);
    if (page.isShared)
      await this.kit.allowSiteAsync(activity, call, page, judged.origin, target, null, left);
    if (await this.kit.origins.isAllowedAsync(page.profileKey, judged.origin)) {
      await this.kit.askAsync(activity, call, ToolKit.request(Resources.navigateAction, Resources.formatOpenTitle(Resources.formatHost(judged.origin)), judged.origin, details, ToolRisk.Low,
        ToolKit.lowRiskOptions), progress);
      return;
    }

    const choices: readonly PermissionOption[] = page.isShared ? [PermissionOption.AllowOnce, PermissionOption.Deny]
      : [PermissionOption.AllowAlways, PermissionOption.Deny, PermissionOption.DenyAlways];
    try {
      await this.kit.askAsync(activity, call, ToolKit.request(Resources.navigateAction, Resources.formatLeaveTitle(Resources.formatHost(judged.origin)), judged.origin, details, ToolRisk.Medium,
        choices, Resources.allowSiteLabel), progress);
    }
    catch (error) {
      if (error instanceof CallDeniedException)
        activity.refuse(new PageRefusal(target, judged.origin));
      throw error;
    }
    if (page.isShared)
      await this.kit.origins.passSharedAsync(page.viewId, page.profileKey, target);
    else
      await this.kit.origins.allowTypedAsync(new TypedAddressRequest(page.profileKey, target));
    if (activity.signal.aborted)
      throw ToolFailures.fromAbort(activity.signal.reason);
  }
}
