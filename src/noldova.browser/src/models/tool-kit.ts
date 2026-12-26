/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageAction, type PageBox } from "@noldova/browser.protocol";
import { WebViewFailureKind } from "@noldova/desktop.protocol";
import { type IModuleLog, type IPermissionDetail, type IPermissionRequest, type IRuntimeWebViews, PermissionOption, ToolAbortReason,
  type ToolCall, ToolContent, type ToolResult, ToolRisk, WebViewFailureException } from "@noldova/desktop.runtime";

import { CallFailureException } from "../exceptions/call-failure.exception.ts";
import { HandedOverException } from "../exceptions/handed-over.exception.ts";
import { MalformedReplyException } from "../exceptions/malformed-reply.exception.ts";
import { PageClosedException } from "../exceptions/page-closed.exception.ts";
import { PageLoadingException } from "../exceptions/page-loading.exception.ts";
import { DevicesInUseException } from "../exceptions/devices-in-use.exception.ts";
import { PageNotControlledException } from "../exceptions/page-not-controlled.exception.ts";
import { PagePdfException } from "../exceptions/page-pdf.exception.ts";
import { ProtocolFailedException } from "../exceptions/protocol-failed.exception.ts";
import { PageChangedAfterGrantException } from "../exceptions/page-changed-after-grant.exception.ts";
import { FocusMovedException } from "../exceptions/focus-moved.exception.ts";
import { RiskRoseException } from "../exceptions/risk-rose.exception.ts";
import { SiteNotSharedException } from "../exceptions/site-not-shared.exception.ts";
import { StaleReferenceException } from "../exceptions/stale-reference.exception.ts";
import { TabNotSharedException } from "../exceptions/tab-not-shared.exception.ts";
import { TakenOverException } from "../exceptions/taken-over.exception.ts";
import { UnsavedPdfException } from "../exceptions/unsaved-pdf.exception.ts";
import { Resources } from "../resources.ts";
import { AccessibilitySnapshot } from "../services/accessibility-snapshot.ts";
import { AimFollower } from "../services/aim-follower.ts";
import { ClosedRootReader } from "../services/closed-root-reader.ts";
import { ConsoleBuffers } from "../services/console-buffers.ts";
import { ContentQuads } from "../services/content-quads.ts";
import { FrameTreeReader } from "../services/frame-tree.reader.ts";
import { HiddenPdfs } from "../services/hidden-pdfs.ts";
import { HistoryPageReader } from "../services/history-page.reader.ts";
import { JsonShapes } from "../services/json-shapes.ts";
import { NavigationWatch } from "../services/navigation-watch.ts";
import { NodeFactsReader } from "../services/node-facts.reader.ts";
import { PageChanges } from "../services/page-changes.ts";
import { PageOrigin } from "../services/page-origin.ts";
import { PendingNavigations } from "../services/pending-navigations.ts";
import { PermissionCards } from "../services/permission-cards.ts";
import { PermissionGate } from "../services/permission-gate.ts";
import { RiskClassifier } from "../services/risk-classifier.ts";
import { RuntimeDomains } from "../services/runtime-domains.ts";
import { SessionPages } from "../services/session-pages.ts";
import { ToolFailures } from "../services/tool-failures.ts";
import { ToolResults } from "../services/tool-results.ts";
import { ViewCalls } from "../services/view-calls.ts";
import type { WorkspaceOrigins } from "../services/workspace-origins.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";
import type { SessionReference } from "../types/session-reference.ts";
import type { AccessibilityNode } from "./accessibility-node.ts";
import { ActionProgress } from "./action-progress.ts";
import { BrowserLimits } from "./browser-limits.ts";
import { CallOptions } from "./call-options.ts";
import { ApprovedElement } from "./approved-element.ts";
import { ElementFacts } from "./element-facts.ts";
import { ElementReference } from "./element-reference.ts";
import { ExpectedLoad } from "./expected-load.ts";
import { FrameFacts } from "./frame-facts.ts";
import { LeftPage } from "./left-page.ts";
import type { MainFrame } from "./main-frame.ts";
import type { NodeFacts } from "./node-facts.ts";
import type { OriginPage } from "./origin-page.ts";
import type { PendingLoad } from "./pending-load.ts";
import type { PageActivity } from "./page-activity.ts";
import { PageStops } from "./page-stops.ts";
import { PaneQueue } from "./pane-queue.ts";
import type { ResolvedElement } from "./resolved-element.ts";
import type { SessionPage } from "./session-page.ts";
import type { SessionStates } from "./session-states.ts";
import { ShownElement } from "./shown-element.ts";
import { ShownPage } from "./shown-page.ts";
import type { SnapshotReference } from "./snapshot-reference.ts";
import type { ShareBinding } from "./share-binding.ts";
import type { TabShare } from "./tab-share.ts";
import type { TabShares } from "./tab-shares.ts";

export class ToolKit {
  public static readonly lowRiskOptions: readonly PermissionOption[] = [PermissionOption.AllowOnce, PermissionOption.AllowAlways, PermissionOption.Deny,
    PermissionOption.DenyAlways];
  private static readonly ACTING_OPTIONS: readonly PermissionOption[] = [PermissionOption.AllowOnce, PermissionOption.AllowAlways, PermissionOption.Deny];
  private static readonly TAKING_OVER_OPTIONS: readonly PermissionOption[] = [PermissionOption.AllowOnce, PermissionOption.TakeOver, PermissionOption.Deny];
  private static readonly HIGH_OPTIONS: readonly PermissionOption[] = [PermissionOption.AllowOnce, PermissionOption.Deny];
  private static readonly SENT_BACK: unique symbol = Symbol("sent back");
  private readonly recordAgent: (page: SessionPage) => void;
  private readonly names: ClosedRootReader;
  public readonly webViews: IRuntimeWebViews;
  public readonly sessions: SessionStates;
  public readonly origins: WorkspaceOrigins;
  public readonly pages: SessionPages;
  public readonly calls: ViewCalls;
  public readonly consoles: ConsoleBuffers;
  public readonly domains: RuntimeDomains;
  public readonly changes: PageChanges;
  public readonly navigations: PendingNavigations;
  public readonly queue: PaneQueue = new PaneQueue();
  public readonly gate: PermissionGate = new PermissionGate();
  public readonly stops: PageStops;
  public readonly shares: TabShares;
  public readonly pdfs: HiddenPdfs;
  public readonly log: IModuleLog;

  public constructor(
    webViews: IRuntimeWebViews,
    sessions: SessionStates,
    origins: WorkspaceOrigins,
    shares: TabShares,
    publish: (payload: JsonObject) => void,
    recordAgent: (page: SessionPage) => void,
    log: IModuleLog) {
    this.webViews = webViews;
    this.sessions = sessions;
    this.origins = origins;
    this.shares = shares;
    this.stops = new PageStops(publish, t => this.letGo(t), t => void this.giveBackAsync(t));
    this.recordAgent = recordAgent;
    this.log = log;
    this.pages = new SessionPages(webViews, shares);
    this.calls = new ViewCalls(webViews.relay);
    this.consoles = new ConsoleBuffers(webViews.relay);
    this.domains = new RuntimeDomains(webViews.relay, this.consoles);
    this.changes = new PageChanges(webViews.relay, this.calls, this.domains, log);
    this.names = new ClosedRootReader(this.calls, log);
    this.navigations = new PendingNavigations(webViews);
    this.pdfs = new HiddenPdfs(webViews, log);
  }

  public static optionsFor(activity: PageActivity, call: ToolCall, progress: ActionProgress, isReferenced: boolean): CallOptions {
    return new CallOptions(activity.signal, () => call.deadline, BrowserLimits.maximumNodeReplyBytes, isReferenced, progress);
  }

  public static handingOver(options: CallOptions): CallOptions {
    return options.withProgress(new ActionProgress(ToolKit.sendNothing));
  }

  public static request(action: string, title: string, origin: string, details: readonly IPermissionDetail[], risk: ToolRisk,
    options: readonly PermissionOption[], alwaysLabel: string = Resources.allowForChatLabel): IPermissionRequest {
    const labels: Partial<Record<PermissionOption.AllowAlways | PermissionOption.TakeOver, string>> = {};
    if (options.includes(PermissionOption.AllowAlways))
      labels[PermissionOption.AllowAlways] = alwaysLabel;
    if (options.includes(PermissionOption.TakeOver))
      labels[PermissionOption.TakeOver] = Resources.typeItMyselfLabel;
    return {
      action: risk === ToolRisk.High ? `${action}${Resources.highRiskActionSuffix}` : action,
      subject: origin,
      title: title.length > Resources.maximumTitleLength ? `${title.slice(0, Resources.maximumTitleLength - 1)}${Resources.shownCut}` : title,
      details,
      risk,
      isAsking: PermissionGate.isAsking(risk),
      options,
      labels
    };
  }

  // Only the person can approve an input or navigation in a shared tab. A site grant never covers an action.
  public static inSharedTab(request: IPermissionRequest): IPermissionRequest {
    const options: readonly PermissionOption[] = request.options.filter(t => t !== PermissionOption.AllowAlways && t !== PermissionOption.DenyAlways);
    const takeOver: string | undefined = request.labels?.[PermissionOption.TakeOver];
    return {
      ...request,
      action: `${request.action}${Resources.sharedTabActionSuffix}`,
      requiresPerson: true,
      isAsking: true,
      options,
      labels: Object.isUndefined(takeOver) ? {} : { [PermissionOption.TakeOver]: takeOver }
    };
  }

  public static actingOptions(risk: ToolRisk, canTakeOver: boolean = false): readonly PermissionOption[] {
    switch (risk) {
      case ToolRisk.Low:
        return ToolKit.lowRiskOptions;
      case ToolRisk.Medium:
        return ToolKit.ACTING_OPTIONS;
      case ToolRisk.High:
        return canTakeOver ? ToolKit.TAKING_OVER_OPTIONS : ToolKit.HIGH_OPTIONS;
    }
  }

  public async actAsync<T>(call: ToolCall, page: SessionPage, action: PageAction, work: (activity: PageActivity) => Promise<T>): Promise<T> {
    const generation: number = this.stops.generationOf(page.instance);
    const share: TabShare | null = page.isShared ? this.findShare(call, page) : null;
    const access = Object.isNull(share) ? null : this.shares.access(call, share);
    return this.queue.runAsync(page.viewId, () => this.whileOpenAsync(page.viewId, async () => {
      if (call.signal.aborted)
        throw ToolFailures.fromAbort(call.signal.reason);
      this.ensureFree(call, page, generation);
      this.ensureAccess(call, share, access);
      this.recordAgent(page);
      this.origins.stopRedirects(page.viewId);
      if (this.origins.isPassing(page.viewId)) {
        await this.origins.stopPassingAsync(page.viewId, page.profileKey);
        // The person may stop or take the page, or the session end, while its typed redirects stop passing.
        this.ensureFree(call, page, generation);
        if (call.signal.aborted)
          throw ToolFailures.fromAbort(call.signal.reason);
      }
      this.ensureAccess(call, share, access);
      const activity: PageActivity = this.stops.begin(page, call.session, call.scope, action, call.signal);
      try {
        await this.controlAsync(activity, page.viewId);
        if (!page.isShared)
          return await work(activity);
        if (PageStops.isMoving(action)) {
          await this.settleOthersLoadAsync(call, page, share, activity.signal);
          await this.origins.holdAsync(page.instance, page.viewId, page.profileKey);
        }
        this.ensureAccess(call, share, access);
        // A navigation asks for the site it goes to rather than the one it leaves.
        const options: CallOptions = ToolKit.optionsFor(activity, call, new ActionProgress(ToolKit.sendNothing), false);
        const source = action === PageAction.Navigating ? null : await this.allowShownSiteAsync(activity, call, page, options);
        this.ensureAccess(call, share, access);
        let result: T;
        try {
          result = await work(activity);
        }
        finally {
          if (action === PageAction.Navigating && this.origins.isPassing(page.viewId))
            await this.origins.stopPassingAsync(page.viewId, page.profileKey);
        }
        // A read gives back what the page showed, so one whose page went to a site the person didn't allow meanwhile gives nothing back.
        if ((action === PageAction.Reading || action === PageAction.Waiting) && !Object.isNull(source)) {
          const after = await this.readFrameAsync(page.viewId, options);
          this.ensureSite(call, page, after.origin);
          if (!source.matchesTree(after))
            throw new PageChangedAfterGrantException();
        }
        this.ensureAccess(call, share, access);
        return result;
      }
      catch (error) {
        // The page's row names the agent from the call's start, so a call the person stopped from it ends as stopped, not as one that came too late.
        throw error instanceof TabNotSharedException && activity.stopSignal.aborted ? ToolFailures.fromAbort(activity.stopSignal.reason, error) : error;
      }
      finally {
        this.stops.finish(activity);
      }
    }));
  }

  // The person takes their own next step in a page: an address they typed, a link they pressed, back, forward or reload. A page an agent acted
  // in, or one opened from there, opens any website from then on, unless a tab that holds it is still shared or an agent's call still runs there.
  public async resumeAsync(instance: string): Promise<void> {
    if (!this.origins.holdersOf(instance).some(t => !Object.isNull(this.shares.find(t)) || this.stops.isCalled(t)))
      await this.openAsync(instance, this.origins.resumeAsync(instance));
  }

  // A view marked from an earlier start of the runtime part, which no control holds now, stops being marked.
  public letGoUnheld(viewId: string): void {
    if (!this.stops.controlsView(viewId))
      this.letGo(viewId);
  }

  public async askAsync(activity: PageActivity, call: ToolCall, request: IPermissionRequest, progress: ActionProgress,
    handOverAsync: (() => Promise<void>) | null = null): Promise<void> {
    const asked: IPermissionRequest = activity.isShared ? ToolKit.inSharedTab(request) : request;
    if (asked.isAsking === true)
      activity.ask();
    try {
      await this.gate.askAsync(call, asked, progress, activity.stopSignal);
    }
    catch (error) {
      if (!Object.isNull(handOverAsync) && error instanceof HandedOverException) {
        activity.handOver();
        await handOverAsync().catch((failure: unknown) => {
          if (!(failure instanceof CallFailureException))
            throw failure;
        });
      }
      throw error;
    }
    finally {
      activity.act();
    }
  }

  // Only this live share keeps the person's site decision.
  public async allowSiteAsync(activity: PageActivity, call: ToolCall, page: SessionPage, origin: string, url: string, title: string | null,
    source: LeftPage): Promise<void> {
    const share: TabShare = this.findShare(call, page);
    if (origin === Resources.opaquePageOrigin)
      throw new TabNotSharedException();
    if (share.allows(origin))
      return;
    const details: IPermissionDetail[] = [PermissionCards.page(url, title), PermissionCards.signIns()];
    if (!Object.isNull(source.load))
      details.push(...PermissionCards.replaced(source.frame.address, source.load.url));
    if (!Object.isNull(share.target))
      details.push(PermissionCards.audience(share.target.audienceNotice));
    const request: IPermissionRequest = {
      ...ToolKit.request(Resources.useSignedInSiteAction, PermissionCards.siteTitle(share.agentName, origin), origin,
        details, ToolRisk.Medium, ToolKit.HIGH_OPTIONS),
      requiresPerson: true,
      isAsking: true,
      labels: { [PermissionOption.AllowOnce]: Resources.allowForShareLabel }
    };
    activity.ask();
    try {
      await this.gate.askAsync(call, request, new ActionProgress(ToolKit.sendNothing), activity.stopSignal);
    }
    finally {
      activity.act();
    }
    const options = ToolKit.optionsFor(activity, call, new ActionProgress(ToolKit.sendNothing), false);
    await this.confirmLeftAsync(page.viewId, source, options);
    // The person may stop sharing the tab while the card waits.
    if (this.findShare(call, page) !== share)
      throw new TabNotSharedException();
    this.shares.allow(share, origin);
  }

  public followAsync<T>(activity: PageActivity, element: ElementReference, request: IPermissionRequest, options: CallOptions, askAsync: () => Promise<T>): Promise<T> {
    return request.isAsking === true ? AimFollower.whileAsync(this.calls, this.changes, element, activity, options, askAsync) : askAsync();
  }

  public async readBoxAsync(viewId: string, backendNodeId: number, options: CallOptions, notLaidOut: (() => CallFailureException) | null = null): Promise<PageBox | null> {
    const quad: readonly number[] | null = await this.readQuadAsync(viewId, backendNodeId, options, notLaidOut);
    return Object.isNull(quad) ? null : ContentQuads.toBox(quad);
  }

  // The element's first box, or null for one with none: the engine answers no quads for some, and refuses the call for one it doesn't lay
  // out, such as an element under display: none. That refusal fails as `notLaidOut` gives, or reads as no box without one.
  public async readQuadAsync(viewId: string, backendNodeId: number, options: CallOptions, notLaidOut: (() => CallFailureException) | null = null)
    : Promise<readonly number[] | null> {
    try {
      return ContentQuads.readFirst(await this.calls.sendAsync(viewId, Resources.getContentQuadsMethod, { backendNodeId }, options));
    }
    catch (error) {
      if (!(error instanceof ProtocolFailedException && error.cause instanceof WebViewFailureException && error.cause.failure.message === Resources.noContentQuads))
        throw error;
      if (!Object.isNull(notLaidOut))
        throw notLaidOut();
      return null;
    }
  }

  // In a shared tab, the origins of the frames inside the page that are another site the person hasn't allowed there, each once; their
  // content runs with the person's sign-ins on that site, so a read leaves it out. None on the session's own page.
  public unallowedFrameOrigins(call: ToolCall, page: SessionPage, frame: FrameFacts): readonly string[] {
    if (!page.isShared)
      return [];
    const share: TabShare = this.findShare(call, page);
    return [...new Set(frame.childOrigins)].filter(t => t === Resources.opaquePageOrigin || (t !== frame.origin && !share.allows(t)));
  }

  public async readFrameAsync(viewId: string, options: CallOptions): Promise<FrameFacts> {
    const frame: FrameFacts = FrameTreeReader.read(await this.calls.sendAsync(viewId, Resources.getFrameTreeMethod, {}, options));
    this.navigations.watch(viewId, frame.frameId, frame.address);
    return frame;
  }

  // The frame of a page an agent reads or acts in. A PDF has neither elements nor text for it, also where the person had it open before.
  public async readPageFrameAsync(viewId: string, options: CallOptions): Promise<FrameFacts> {
    const frame: FrameFacts = await this.readFrameAsync(viewId, options);
    if (frame.isPdf)
      throw new PagePdfException();
    return frame;
  }

  // The page the view shows, also while its main frame waits for the next document: the one read every tool that names a page then uses.
  public async readShownPageAsync(viewId: string, options: CallOptions): Promise<OriginPage> {
    return HistoryPageReader.readAsync(this.calls, this.navigations, viewId, options);
  }

  // Runs `readAsync` once no navigation of the view's main frame waits for its next document, waiting for a pending one until `until`, as
  // every call the page answers waits for that document; a navigation that starts during the read sends it back to that wait. `null` when
  // a navigation still waits at `until`. A read sent back ends before the next one starts, so none of its late steps undoes the next's.
  public async readSettledAsync<T>(viewId: string, until: number, signal: AbortSignal, readAsync: () => Promise<T>): Promise<T | null> {
    for (;;) {
      if (!await this.navigations.settleAsync(viewId, until, signal))
        return null;
      const reading: Promise<T> = readAsync();
      const outcome: Awaited<T> | typeof ToolKit.SENT_BACK = await Promise.race([reading, this.navigations.startedAsync(viewId).then((): typeof ToolKit.SENT_BACK => ToolKit.SENT_BACK)]);
      if (outcome !== ToolKit.SENT_BACK)
        return outcome;
      // Its outcome tells nothing once the read was sent back, so its failure is let go with it.
      const ended: Promise<PromiseSettledResult<Awaited<T>>[]> = Promise.allSettled([reading]);
      if (!await this.navigations.settleAsync(viewId, until, signal))
        return null;
      await ended;
    }
  }

  // The frame an input goes to, which a PDF takes none of.
  public async readActingFrameAsync(viewId: string, options: CallOptions): Promise<FrameFacts> {
    const frame: FrameFacts = await this.readNextFrameAsync(viewId, options);
    if (frame.isPdf)
      throw new PagePdfException();
    return frame;
  }

  // The frame an input or a navigation finds, read once no navigation of the view's main frame waits for its next document. One still waiting by the
  // call's read margin fails the call before any input, as every call the page answers would wait for that document past the deadline.
  private async readNextFrameAsync(viewId: string, options: CallOptions): Promise<FrameFacts> {
    const frame: FrameFacts | null = await this.readSettledAsync(viewId, options.deadline - Resources.readMarginMilliseconds, options.signal,
      () => this.readFrameAsync(viewId, options));
    if (Object.isNull(frame))
      throw new PageLoadingException();
    return frame;
  }

  // The answer of a read whose page still waits for its next document: the page the view still shows, which the page itself isn't asked
  // for, and the note that the next one is still loading.
  public async stillLoadingAsync(page: SessionPage, options: CallOptions): Promise<ToolResult> {
    if (page.isShared)
      throw new PageLoadingException();
    const viewId = page.viewId;
    const shown: OriginPage = await this.readShownPageAsync(viewId, options);
    return ToolResults.page(shown.origin, [ToolContent.fromText(Resources.formatNavigated(shown.page.url, shown.page.title), shown.origin),
      ToolContent.fromText(Resources.stillLoading, null)], shown.page);
  }

  public async confirmDocumentAsync(viewId: string, documentId: string, options: CallOptions): Promise<void> {
    if ((await this.readFrameAsync(viewId, options)).documentId !== documentId)
      throw new PageChangedAfterGrantException();
  }

  // The page a navigate leaves. A navigation whose document doesn't come within a short wait is one the navigate may take the place of, so the
  // page still shown is the one its main frame last showed; in a tab of the person's only one this share's navigate started is. Any other still
  // waiting by the call's read margin fails the call, and so does each one when that short wait leaves the call no time to go anywhere.
  public async readLeftAsync(call: ToolCall, page: SessionPage, options: CallOptions): Promise<LeftPage> {
    const latest: number = options.deadline - Resources.readMarginMilliseconds;
    const until: number = Math.min(Date.now() + Resources.pendingDocumentWaitMilliseconds, latest);
    const frame: FrameFacts | null = await this.readSettledAsync(page.viewId, until, options.signal, () => this.readFrameAsync(page.viewId, options));
    if (!Object.isNull(frame))
      return new LeftPage(frame);
    const load: PendingLoad | null = this.navigations.pendingOf(page.viewId);
    if (Object.isNull(load) || Date.now() >= latest || (page.isShared && load.share !== this.findShare(call, page)))
      return new LeftPage(await this.readNextFrameAsync(page.viewId, options));
    const { id, address }: MainFrame = load.frame;
    return new LeftPage(new FrameFacts(address, PageOrigin.ofAddress(address), "", id, null), load);
  }

  // Whether the view still shows the page a navigate leaves and, when the navigate takes a load's place, still waits for its document.
  public async isLeavingAsync(viewId: string, left: LeftPage, options: CallOptions): Promise<boolean> {
    return Object.isNull(left.load) ? left.frame.matchesDocument(await this.readFrameAsync(viewId, options))
      : this.navigations.pendingOf(viewId) === left.load && left.load.frame.address === left.frame.url;
  }

  // Fails unless the view still shows the page a navigate leaves, as `isLeavingAsync` says.
  public async confirmLeftAsync(viewId: string, left: LeftPage, options: CallOptions): Promise<void> {
    if (!await this.isLeavingAsync(viewId, left, options))
      throw new PageChangedAfterGrantException();
  }

  // Has the load a navigate is about to start in a tab of the person's count as this share's own.
  public expectLoad(call: ToolCall, page: SessionPage, url: string): void {
    if (page.isShared)
      this.navigations.expect(page.viewId, new ExpectedLoad(url, this.findShare(call, page)));
  }

  public async approveElementAsync(call: ToolCall, page: SessionPage, frame: FrameFacts, element: ElementReference, options: CallOptions,
    askAsync: (facts: ElementFacts, shown: ShownElement) => Promise<ToolRisk>): Promise<ApprovedElement> {
    let facts = await this.readElementAsync(page.viewId, element.backendNodeId, options);
    let shown = await this.readShownElementAsync(page.viewId, element.backendNodeId, facts, options);
    if (!page.isShared) {
      const risk = await askAsync(facts, shown);
      await this.confirmDocumentAsync(page.viewId, frame.documentId, options);
      return new ApprovedElement(facts, shown, risk);
    }
    // Keep the same backend node. A changed action gets one fresh decision before any input.
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.confirmSharedFrameAsync(call, page, frame, options);
      if (Object.isNull(facts.path))
        throw new PageChangedAfterGrantException();
      const risk = await askAsync(facts, shown);
      const now = await this.readElementAsync(page.viewId, element.backendNodeId, options);
      const label = await this.readShownElementAsync(page.viewId, element.backendNodeId, now, options);
      await this.confirmSharedFrameAsync(call, page, frame, options);
      if (facts.matches(now) && shown.matches(label))
        return new ApprovedElement(facts, shown, risk);
      facts = now;
      shown = label;
    }
    throw new PageChangedAfterGrantException();
  }

  public async confirmSharedFrameAsync(call: ToolCall, page: SessionPage, frame: FrameFacts, options: CallOptions): Promise<void> {
    const current = await this.readFrameAsync(page.viewId, options);
    if (!frame.matchesDocument(current) || current.origin === Resources.opaquePageOrigin || !this.findShare(call, page).allows(current.origin))
      throw new PageChangedAfterGrantException();
  }

  public async confirmSharedElementAsync(call: ToolCall, page: SessionPage, frame: FrameFacts, element: ElementReference,
    facts: ElementFacts, shown: ShownElement, options: CallOptions): Promise<void> {
    const now = await this.readElementAsync(page.viewId, element.backendNodeId, options);
    if (!facts.matches(now) || !shown.matches(await this.readShownElementAsync(page.viewId, element.backendNodeId, now, options)))
      throw new PageChangedAfterGrantException();
    await this.confirmSharedFrameAsync(call, page, frame, options);
  }

  public async confirmRiskAsync(viewId: string, backendNodeId: number, granted: ElementFacts, risk: ToolRisk, classify: (facts: ElementFacts) => ToolRisk,
    options: CallOptions, rose: () => CallFailureException = () => new RiskRoseException()): Promise<void> {
    const now: ElementFacts = await this.readElementAsync(viewId, backendNodeId, options);
    if (!Object.isNull(granted.path) && Object.isNull(now.path))
      throw new PageChangedAfterGrantException();
    if (risk !== ToolRisk.High && classify(now) === ToolRisk.High)
      throw rose();
  }

  // The text goes to the element that holds the focus, which a page's focus handler, or a closed shadow root that takes the focus for its
  // host, can make another element than the field once it is focused: an element outside the field fails, one inside it is rated as the
  // field is, and a secret field in a closed shadow root of the focused element, which no function can see into, rates as high.
  public async confirmFocusAsync(viewId: string, backendNodeId: number, granted: ElementFacts, risk: ToolRisk, classify: (facts: ElementFacts) => ToolRisk,
    options: CallOptions): Promise<void> {
    const focused: JsonObject = await this.readFocusedAsync(viewId, backendNodeId, options);
    const focusedId: number = NodeFactsReader.readBackendNodeId(focused);
    if (focusedId !== backendNodeId && !NodeFactsReader.holds(await this.calls.sendAsync(viewId, Resources.describeNodeMethod,
      { backendNodeId, depth: Resources.wholeSubtreeDepth, pierce: true }, options.withMaximumReplyBytes(BrowserLimits.maximumTreeReplyBytes)), focusedId))
      throw new FocusMovedException();
    if (risk !== ToolRisk.High && NodeFactsReader.readClosedRoots(focused).some(t => RiskClassifier.isSecret(t)))
      throw new RiskRoseException();
    if (focusedId !== backendNodeId)
      await this.confirmRiskAsync(viewId, focusedId, granted, risk, classify, options);
  }

  // The node of the element a session's reference names: the element the snapshot that gave the reference kept in the page, while it is
  // still there.
  public async findReferencedNodeAsync(session: string, id: string, viewId: string, documentId: string, options: CallOptions): Promise<ElementReference> {
    const reference: SessionReference = this.sessions.resolveReference(session, id, viewId, documentId);
    return await reference.accept<Promise<ElementReference>>({
      visitSnapshotElement: (kept: SnapshotReference): Promise<ElementReference> => this.findSnapshotNodeAsync(kept, viewId, documentId, options),
      visitClosedElement: (closed: ElementReference): Promise<ElementReference> => Promise.resolve(closed)
    });
  }

  public async readElementAsync(viewId: string, backendNodeId: number, options: CallOptions): Promise<ElementFacts> {
    const element: ResolvedElement = await this.changes.resolveElementAsync(viewId, backendNodeId, options);
    try {
      const reply: JsonObject = await this.changes.readElementAsync(viewId, element.objectId, options);
      const path: readonly NodeFacts[] | null = NodeFactsReader.readPath(reply);
      // Only a submit is rated by its form, so only then is the form read, which on a page wrapped in one form is the whole page.
      const isSubmitting: boolean = !Object.isNull(path) && (RiskClassifier.submitsClick(path) || RiskClassifier.submitsEnter(path));
      const form: JsonObject | null = isSubmitting ? await this.changes.readFormAsync(viewId, element.objectId, options) : null;
      // The world is found by its context number, which a navigation can pass to the new document's own world, whose script could change
      // what the function reads, so the facts count only from the document the world was found in.
      if ((await this.readFrameAsync(viewId, options)).documentId !== element.documentId)
        throw new StaleReferenceException();
      return NodeFactsReader.readElement(reply, Object.isNull(form) ? null : NodeFactsReader.readSubtree(form));
    }
    finally {
      await this.changes.releaseAsync(viewId, element.objectId, options);
    }
  }

  public async selectFieldAsync(viewId: string, backendNodeId: number, options: CallOptions): Promise<boolean> {
    const element: ResolvedElement = await this.changes.resolveElementAsync(viewId, backendNodeId, options);
    try {
      return await this.changes.selectFieldAsync(viewId, element.objectId, options);
    }
    finally {
      await this.changes.releaseAsync(viewId, element.objectId, options);
    }
  }

  public async readTitleOfAsync(viewId: string, documentId: string, options: CallOptions): Promise<string> {
    const title: string = AccessibilitySnapshot.readTitle(AccessibilitySnapshot.readNodes(
      await this.calls.sendAsync(viewId, Resources.getFullAXTreeMethod, { depth: Resources.rootLevelDepth }, options.withMaximumReplyBytes(BrowserLimits.maximumTreeReplyBytes))));
    return (await this.readFrameAsync(viewId, options)).documentId === documentId ? title : "";
  }

  public async readShownElementAsync(viewId: string, backendNodeId: number, facts: ElementFacts, options: CallOptions): Promise<ShownElement> {
    const nodes: readonly AccessibilityNode[] = AccessibilitySnapshot.readNodes(
      await this.calls.sendAsync(viewId, Resources.getPartialAXTreeMethod, { backendNodeId, fetchRelatives: false }, options.withMaximumReplyBytes(BrowserLimits.maximumTreeReplyBytes))).nodes;
    const node: AccessibilityNode | undefined = nodes.find(t => t.backendNodeId === backendNodeId);
    if (Object.isUndefined(node))
      throw new MalformedReplyException();
    const target: NodeFacts | undefined = facts.path?.at(-1);
    return new ShownElement(node.role, await this.readNameAsync(viewId, node, options), Object.isUndefined(target) || RiskClassifier.isSecret(target));
  }

  // The node's name with each secret field's value below it masked, which the engine builds into a label's or a container's name.
  public readNameAsync(viewId: string, node: AccessibilityNode, options: CallOptions): Promise<string> {
    return this.names.readNameAsync(viewId, node, options);
  }

  // Sends the input `send` gives and reports the call done. An input that makes the page navigate its main frame in place, as a link's click
  // or a form's Enter does, is reported once that navigation loaded, with the page it loaded, or as still loading when the call's time ends
  // first. The page asks for the navigation while it handles the input, and answers a call only after that, so the call after the input
  // lets its request arrive before the wait is decided. Once the engine started the navigation, a call the page answers waits until the
  // next document's answer came, so the request ends that call's wait, and a page still loading is read from the view's history. A busy
  // page can still ask only while the answer's page is read, so the watch goes on over that read, and a navigation asked for or started
  // during it is waited for as well before the page is read again. In a shared tab, a page the input took to a site the person hasn't
  // allowed there is named only by its host, and its title isn't read.
  public async doneAsync(call: ToolCall, page: SessionPage, frameId: string, message: string, element: ShownElement | null, options: CallOptions,
    send: () => Promise<void>): Promise<ToolResult> {
    const viewId: string = page.viewId;
    await this.calls.sendAsync(viewId, Resources.enableMethod, {}, options);
    const until: number = options.deadline - Resources.readMarginMilliseconds;
    const watch: NavigationWatch = new NavigationWatch(this.webViews, viewId, frameId);
    let done: ToolResult | null;
    try {
      await send();
      const turn: Promise<JsonObject> = this.calls.sendAsync(viewId, Resources.enableMethod, {}, options);
      // The race fails with the call; once the request came, the call's later answer or failure tells nothing.
      turn.catch(() => undefined);
      await Promise.race([turn, watch.requested]);
      let isAsked: boolean;
      do {
        isAsked = watch.isAsked;
        done = await watch.waitAsync(until, options.signal)
          ? await this.readSettledAsync(viewId, until, options.signal, () => this.readDoneAsync(call, page, message, element, options)) : null;
      }
      while (!Object.isNull(done) && !isAsked && watch.isAsked);
    }
    finally {
      watch[Symbol.dispose]();
    }
    if (!Object.isNull(done))
      return done;
    if (page.isShared)
      return ToolResults.status(message);
    const shown: OriginPage = await this.readShownPageAsync(viewId, options);
    return ToolResults.done(message, shown.origin, shown.page, element, false);
  }

  // The report of an input whose page is done with it, naming the page the view shows now.
  private async readDoneAsync(call: ToolCall, page: SessionPage, message: string, element: ShownElement | null, options: CallOptions): Promise<ToolResult> {
    const viewId: string = page.viewId;
    const frame: FrameFacts = await this.readFrameAsync(viewId, options);
    if (page.isShared && (frame.origin === Resources.opaquePageOrigin || !Object.isNull(frame.failedUrl) || !frame.documentId || !frame.frameId))
      return ToolResults.status(message);
    if (this.isUnallowedSite(call, page, frame.origin))
      return ToolResults.doneOnUnallowedSite(message, frame.origin, element);
    const title = await this.readTitleOfAsync(viewId, frame.documentId, options);
    if (page.isShared)
      await this.confirmSharedFrameAsync(call, page, frame, options);
    return ToolResults.done(message, frame.origin, new ShownPage(frame.url, title), element, true);
  }

  // In a shared tab, an origin of another site the person hasn't allowed there, an unknown script context's included; never on the
  // session's own page.
  public isUnallowedSite(call: ToolCall, page: SessionPage, origin: string): boolean {
    return page.isShared && (origin === Resources.opaquePageOrigin || !this.findShare(call, page).allows(origin));
  }

  // A handed-over action, a shared tab's site card and the reads around it send no input of their own.
  private static sendNothing(): void {
    return;
  }

  // The subtree of the element that holds the focus, read from the field's document.
  private async readFocusedAsync(viewId: string, backendNodeId: number, options: CallOptions): Promise<JsonObject> {
    const element: ResolvedElement = await this.changes.resolveElementAsync(viewId, backendNodeId, options);
    try {
      const focused: JsonObject | null = await this.changes.readFocusedAsync(viewId, element.objectId, options);
      if ((await this.readFrameAsync(viewId, options)).documentId !== element.documentId)
        throw new StaleReferenceException();
      if (Object.isNull(focused))
        throw new FocusMovedException();
      return focused;
    }
    finally {
      await this.changes.releaseAsync(viewId, element.objectId, options);
    }
  }

  // The node of the element a snapshot kept in the page, while it is still there.
  private async findSnapshotNodeAsync(reference: SnapshotReference, viewId: string, documentId: string, options: CallOptions): Promise<ElementReference> {
    const objectId: string | null = await this.changes.findSnapshotElementAsync(viewId, reference.index, options);
    if (Object.isNull(objectId))
      throw new StaleReferenceException();
    try {
      const node: JsonValue | undefined = (await this.calls.sendAsync(viewId, Resources.describeNodeMethod, { objectId }, options))[Resources.nodeField];
      const backendNodeId: JsonValue | undefined = JsonShapes.isObject(node) ? node[Resources.backendNodeIdField] : undefined;
      if (!Object.isNumber(backendNodeId))
        throw new MalformedReplyException();
      return new ElementReference(viewId, documentId, backendNodeId);
    }
    finally {
      await this.changes.releaseAsync(viewId, objectId, options);
    }
  }

  // The view keeps drawing while hidden only while it is marked, and a document it loads hidden takes no press until it draws, so a call
  // that can't mark it does nothing rather than report an input that never arrived. An earlier view of the page that the control marked
  // stops being marked first, and the control holds the new mark from its request, so a control that ends meanwhile still ends it.
  private async controlAsync(activity: PageActivity, viewId: string): Promise<void> {
    const marked: string | null = activity.markedViewId;
    if (!Object.isNull(marked) && marked !== viewId)
      this.letGo(marked);
    activity.mark(viewId);
    try {
      await this.webViews.setControlledAsync(viewId, true);
    }
    catch (error) {
      activity.mark(null);
      if (error instanceof WebViewFailureException && error.failure.kind === WebViewFailureKind.DevicesInUse)
        throw new DevicesInUseException(error);
      if (error instanceof WebViewFailureException && error.failure.kind === WebViewFailureKind.UnsavedPdf)
        throw new UnsavedPdfException(error);
      throw new PageNotControlledException(viewId, error);
    }
  }

  // A view already closed has no mark left to end, so its answer isn't logged.
  private letGo(viewId: string): void {
    this.webViews.setControlledAsync(viewId, false).catch((error: unknown) => {
      if (!(error instanceof WebViewFailureException && error.failure.kind === WebViewFailureKind.ViewClosed))
        this.log.write(Resources.formatControlNotCleared(viewId, String(error)));
    });
  }

  // An agent whose call runs there meanwhile keeps the PDF hidden, as the page is its own again.
  private async giveBackAsync(instance: string): Promise<void> {
    await this.openAsync(instance, this.origins.releaseAsync(instance));
    if (!this.stops.isCalled(instance))
      await this.pdfs.showAsync(instance);
  }

  // A page that can't be opened to any website again keeps to the list, so its failure is only logged.
  private async openAsync(instance: string, opening: Promise<void>): Promise<void> {
    try {
      await opening;
    }
    catch (error) {
      if (!ToolFailures.isViewClosed(error))
        this.log.write(Resources.formatPageNotOpened(instance, String(error)));
    }
  }

  private async allowShownSiteAsync(activity: PageActivity, call: ToolCall, page: SessionPage, options: CallOptions): Promise<FrameFacts> {
    const source = await this.readFrameAsync(page.viewId, options);
    if (source.origin === Resources.opaquePageOrigin || !Object.isNull(source.failedUrl) || !source.documentId || !source.frameId)
      throw new TabNotSharedException();
    if (!this.findShare(call, page).allows(source.origin)) {
      const shown = await this.readShownPageAsync(page.viewId, options);
      if (shown.origin !== source.origin || shown.page.url !== source.url)
        throw new PageChangedAfterGrantException();
      await this.allowSiteAsync(activity, call, page, source.origin, source.url, shown.page.title, new LeftPage(source));
    }
    return source;
  }

  // Holding a tab to its list stops a load that still runs there, so a load the person started ends first, or fails the call by its read margin.
  private async settleOthersLoadAsync(call: ToolCall, page: SessionPage, share: TabShare | null, signal: AbortSignal): Promise<void> {
    const load: PendingLoad | null = this.navigations.pendingOf(page.viewId);
    if (!Object.isNull(load) && load.share !== share && !await this.navigations.settleAsync(page.viewId, call.deadline - Resources.readMarginMilliseconds, signal))
      throw new PageLoadingException();
  }

  private ensureSite(call: ToolCall, page: SessionPage, origin: string): void {
    if (this.isUnallowedSite(call, page, origin))
      throw new SiteNotSharedException(origin);
  }

  private ensureAccess(call: ToolCall, share: TabShare | null, access: TabShare | ShareBinding | null): void {
    if (!Object.isNull(share) && (Object.isNull(access) || this.shares.access(call, share) !== access))
      throw new TabNotSharedException();
  }

  private findShare(call: ToolCall, page: SessionPage): TabShare {
    const share: TabShare | null = this.shares.find(page.instance);
    if (Object.isNull(share) || Object.isNull(this.shares.access(call, share)))
      throw new TabNotSharedException();
    return share;
  }

  // Runs a call's turn on its view, which says that the page closed when the view is gone before the turn or by the time it fails.
  private async whileOpenAsync<T>(viewId: string, turn: () => Promise<T>): Promise<T> {
    if (!this.isOpen(viewId))
      throw new PageClosedException();
    try {
      return await turn();
    }
    catch (error) {
      throw ToolFailures.isViewClosed(error) || !this.isOpen(viewId) ? new PageClosedException(error) : error;
    }
  }

  private isOpen(viewId: string): boolean {
    return this.webViews.list().some(t => t.id === viewId);
  }

  private ensureFree(call: ToolCall, page: SessionPage, generation: number): void {
    if (this.stops.isTakenOver(page.instance, call.session, call.scope))
      throw new TakenOverException();
    if (this.stops.generationOf(page.instance) !== generation)
      throw ToolFailures.interrupted(ToolAbortReason.Stopped);
  }
}
