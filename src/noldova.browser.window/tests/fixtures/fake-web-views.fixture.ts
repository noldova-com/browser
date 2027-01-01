/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, type ComponentRef, EnvironmentInjector, type Type, createComponent } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { QualifiedName, type WebViewDownloads, WebViewEvent, WebViewEventKind, WebViewNavigation, WebViewNavigationKind, WebViewPane, type WebViewPermissionAnswer, WebViewSleepAnswer, type WebViewZooms } from "@noldova/desktop.protocol";
import type { IWebViewFound, IWebViewHandle, IWebViewLayer, IWebViewLink, IWebViewNavigateOptions, IWebViewOpenOptions, WebViewDismissal } from "@noldova/desktop.window";
import { FakeWindowWebViews } from "@noldova/desktop.window/testing";

import { ViewEventKind } from "../../src/app/enums/view-event-kind.ts";
import { ViewCloseEvent } from "../../src/app/models/view-close-event.ts";
import { ViewCrashEvent } from "../../src/app/models/view-crash-event.ts";
import type { ViewEvent } from "../../src/app/models/view-event.ts";
import { ViewFilesEvent } from "../../src/app/models/view-files-event.ts";
import { ViewLoadFailureEvent } from "../../src/app/models/view-load-failure-event.ts";
import { ViewNewWindowEvent } from "../../src/app/models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../../src/app/models/view-refusal-event.ts";
import { ViewRequestRefusalEvent } from "../../src/app/models/view-request-refusal-event.ts";
import { ViewStateEvent } from "../../src/app/models/view-state-event.ts";
import { ViewZoomEvent } from "../../src/app/models/view-zoom-event.ts";
import { Resources } from "../../src/resources.ts";

export type NavigationScript =
  | { readonly kind: "load"; readonly title: string }
  | { readonly kind: "redirect"; readonly to: string; readonly title: string; readonly isRefused?: boolean }
  | { readonly kind: "pending" }
  // The site hasn't answered, so the view still tells of the page it shows.
  | { readonly kind: "awaited" }
  // The navigation is answered before the view tells of its load, which the test does.
  | { readonly kind: "unheard" }
  | { readonly kind: "refuse"; readonly isUnreachable?: boolean; readonly isAppPort?: boolean }
  | { readonly kind: "fail"; readonly code: number; readonly description: string };

type WebViewDetails = ConstructorParameters<typeof WebViewEvent>[3];

export class WebViewValues {
  public static readonly started: WebViewNavigation = new WebViewNavigation(WebViewNavigationKind.Started);
  public static readonly noHistory: WebViewNavigation = new WebViewNavigation(WebViewNavigationKind.NoHistory);
  public static readonly page: WebViewPane = WebViewValues.pane("browser.page");

  public static refused(origin: string, isUnreachable: boolean = false, isAppPort: boolean = false): WebViewNavigation {
    return new WebViewNavigation(WebViewNavigationKind.Refused, origin, isUnreachable, false, null, isAppPort);
  }

  public static pane(name: string, instance: string | null = null): WebViewPane {
    return new WebViewPane(QualifiedName.parse(name), instance);
  }
}

export class FakeWebView implements IWebViewHandle {
  private static readonly MODULE: string = "browser";
  private static readonly FOREGROUND_TAB: string = "foreground-tab";
  private static readonly GIVEN_ORIGIN: string = "https://one.example";
  private static readonly CLOSED: string = "The web view is closed.";
  private static readonly KINDS: Readonly<Record<ViewEvent["kind"], WebViewEventKind>> = {
    [ViewEventKind.Closed]: WebViewEventKind.Closed,
    [ViewEventKind.Crashed]: WebViewEventKind.Crashed,
    [ViewEventKind.State]: WebViewEventKind.State,
    [ViewEventKind.LoadFailed]: WebViewEventKind.LoadFailed,
    [ViewEventKind.NavigationRefused]: WebViewEventKind.NavigationRefused,
    [ViewEventKind.ProfileCleared]: WebViewEventKind.ProfileCleared,
    [ViewEventKind.RequestRefused]: WebViewEventKind.RequestRefused,
    [ViewEventKind.NewWindowRequested]: WebViewEventKind.NewWindowRequested,
    [ViewEventKind.Key]: WebViewEventKind.Key,
    [ViewEventKind.History]: WebViewEventKind.History,
    [ViewEventKind.Zoom]: WebViewEventKind.Zoom,
    [ViewEventKind.Favicon]: WebViewEventKind.Favicon,
    [ViewEventKind.FilesGiven]: WebViewEventKind.FilesGiven
  };
  private static readonly LEAST_ZOOM: number = 0.25;
  private static readonly GREATEST_ZOOM: number = 5;
  private static readonly ZOOM_STEPS: readonly number[] = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

  private readonly scripts: Map<string, NavigationScript>;
  private readonly listeners: Set<(event: WebViewEvent) => void> = new Set<(event: WebViewEvent) => void>();
  private readonly dismissals: Set<(reason: WebViewDismissal) => void> = new Set<(reason: WebViewDismissal) => void>();
  private readonly links: Set<(link: IWebViewLink | null) => void> = new Set<(link: IWebViewLink | null) => void>();
  private readonly history: string[] = [];
  private index: number = -1;
  private current: ViewStateEvent = new ViewStateEvent("", "", false, false, false);
  private failure: Error | null = null;
  private readonly unmountedNavigations: (() => void)[] = [];
  private factor: number = 1;
  private isCrashed: boolean = false;

  public readonly id: string;
  public readonly pane: WebViewPane;
  public readonly profileKey: string;
  public readonly anchorName: string;
  public readonly calls: string[] = [];
  // The addresses the person asked for, whose navigation counts as their press.
  public readonly asked: string[] = [];
  // The addresses on this computer or its network the person asked for themself.
  public readonly openedLocal: string[] = [];
  // The addresses a page chose, with that page's origin and the form it sends.
  public readonly led: (readonly [string, string | null, string | null])[] = [];
  // The addresses after which an earlier answer to what a page may use still doesn't count.
  public readonly keptAsking: string[] = [];
  // The addresses it went to as its opening, with which the view brings back the pages the tab had or loads the page of a copied history.
  public readonly openings: string[] = [];
  public readonly answers: string[] = [];
  // The zooms the module gave, which are no call of a test's own list, since every view gets them as it opens.
  public readonly zooms: WebViewZooms[] = [];
  // Those it had as it was first sent to an address.
  public firstZooms: WebViewZooms | null = null;
  public answersPermission: () => Promise<boolean> = () => Promise.resolve(true);
  public readonly keyAnswers: string[] = [];
  public answersSecurityKey: () => Promise<boolean> = () => Promise.resolve(true);
  public readonly appAnswers: string[] = [];
  public answersAppLink: () => Promise<boolean> = () => Promise.resolve(true);
  public readonly downloadChoices: WebViewDownloads[] = [];
  public downloadChoiceFailure: Error | null = null;
  public readonly element: HTMLElement = FakeWebView.createElement();
  public host: HTMLElement | null = null;
  public isShown: boolean = false;
  public isClosed: boolean = false;
  public isFullScreen: boolean = false;
  public hasDeveloperTools: boolean = false;
  // Whether the page came from a sent form, whose reload only asks the person, over a view that shows, and otherwise says that it couldn't.
  public holdsForm: boolean = false;
  public formQuestions: number = 0;
  public findAnswer: (call: string) => Promise<IWebViewFound> = () => Promise.resolve(FakeWebView.found(0, 0));
  // What speaks against the view's sleep, or null.
  public awakeReason: WebViewSleepAnswer | null = null;
  // What the view waits for before it answers a call to sleep.
  public sleepWait: Promise<void> = Promise.resolve();
  public layerFailure: Error | null = null;
  public layersOpened: number = 0;
  public layerElement: HTMLElement | null = null;
  public lastLayer: ComponentRef<unknown> | null = null;
  private closeLayer: (() => void) | null = null;

  public constructor(id: string, pane: WebViewPane, profileKey: string, scripts: Map<string, NavigationScript>) {
    this.id = id;
    this.pane = pane;
    this.profileKey = profileKey;
    this.anchorName = `--fake-web-view-${id}`;
    this.scripts = scripts;
  }

  public get linkWatches(): number {
    return this.links.size;
  }

  // Tells the link under the person's mouse at a place in the view, or the one they reached with the keyboard, or that there is none.
  public pointAt(address: string | null, x: number | null = null, y: number = 0): void {
    for (const listener of [...this.links])
      listener(address === null ? null : { address, pointer: x === null ? null : { x, y } });
  }

  public turnFullScreen(isFullScreen: boolean): void {
    this.isFullScreen = isFullScreen;
    this.emitOther(WebViewEventKind.FullScreen, { isFullScreen, origin: null });
  }

  public get dismissalWatches(): number {
    return this.dismissals.size;
  }

  public watchDismissal(listener: (reason: WebViewDismissal) => void): () => void {
    this.dismissals.add(listener);
    return () => void this.dismissals.delete(listener);
  }

  public watchLink(listener: (link: IWebViewLink | null) => void): () => void {
    this.links.add(listener);
    return () => void this.links.delete(listener);
  }

  // Ends every wait with what the person, or a navigation, did in the page, as the host does.
  public raiseDismissal(reason: WebViewDismissal): void {
    const told: readonly ((reason: WebViewDismissal) => void)[] = [...this.dismissals];
    this.dismissals.clear();
    for (const listener of told)
      listener(reason);
  }

  public async getZoomAsync(): Promise<number> {
    this.record("getZoom");
    return this.factor;
  }

  public async setZoomAsync(factor: number): Promise<number> {
    this.record(`setZoom ${String(factor)}`);
    return this.takeZoom(factor);
  }

  public async setZoomsAsync(zooms: WebViewZooms): Promise<void> {
    if (this.isClosed)
      throw new Error(FakeWebView.CLOSED);
    this.zooms.push(zooms);
  }

  public async zoomInAsync(): Promise<number> {
    this.record("zoomIn");
    return this.takeZoom(FakeWebView.ZOOM_STEPS.find(t => t > this.factor) ?? this.factor);
  }

  public async zoomOutAsync(): Promise<number> {
    this.record("zoomOut");
    return this.takeZoom(FakeWebView.ZOOM_STEPS.findLast(t => t < this.factor) ?? this.factor);
  }

  public static found(active: number, matches: number, isTimedOut: boolean = false, isEnded: boolean = false): IWebViewFound {
    return { matches, active, isTimedOut, isEnded };
  }

  public async findAsync(text: string): Promise<IWebViewFound> {
    const call: string = `find ${text}`;
    this.record(call);
    return this.findAnswer(call);
  }

  public async findNextAsync(): Promise<IWebViewFound> {
    this.record("findNext");
    return this.findAnswer("findNext");
  }

  public async findPreviousAsync(): Promise<IWebViewFound> {
    this.record("findPrevious");
    return this.findAnswer("findPrevious");
  }

  public endFind(): void {
    this.record("endFind");
  }

  public failNextCall(error: Error): void {
    this.failure = error;
  }

  public emit(event: ViewEvent): void {
    if (event instanceof ViewZoomEvent)
      this.factor = event.factor;
    const { kind, ...details } = event;
    this.send(new WebViewEvent(FakeWebView.MODULE, this.id, FakeWebView.KINDS[kind], FakeWebView.write(event, details)));
  }

  private static write(event: ViewEvent, details: WebViewDetails): WebViewDetails {
    if (event instanceof ViewZoomEvent)
      return event.isBySite ? { factor: event.factor, bySite: true } : { factor: event.factor };
    if (event instanceof ViewRequestRefusalEvent)
      return { ...details, request: Resources.refusedRequestNames[event.request] ?? null };
    if (event instanceof ViewNewWindowEvent)
      return { address: event.address, hadRecentInput: event.hadRecentInput, origin: event.origin,
        disposition: event.isBackgroundTab ? Resources.backgroundTabDisposition : FakeWebView.FOREGROUND_TAB, fromPress: event.isFromPress, fromLink: event.isFromLink,
        ...Object.isNull(event.form) ? {} : { form: event.form } };
    if (event instanceof ViewFilesEvent)
      return { origin: FakeWebView.GIVEN_ORIGIN };
    if (event instanceof ViewRefusalEvent)
      return { address: event.address, origin: event.origin, isRedirect: event.isRedirect, fromPress: event.isFromPress, ...event.isUnreachable ? { isUnreachable: true } : {}, ...event.isAppPort ? { isAppPort: true } : {} };
    if (event instanceof ViewStateEvent)
      return { address: event.address, title: event.title, isLoading: event.isLoading, canGoBack: event.canGoBack, canGoForward: event.canGoForward,
        ...event.isPdfHidden ? { isPdfHidden: true } : {} };
    return details;
  }

  public emitOther(kind: WebViewEventKind, details: WebViewDetails): void {
    this.send(new WebViewEvent(FakeWebView.MODULE, this.id, kind, details));
  }

  public send(event: WebViewEvent): void {
    for (const listener of [...this.listeners])
      listener(event);
  }

  // Crashes the page, which, as in Noldova Desktop, answers a reload with no history until a navigation or a move brings it back.
  public crash(): void {
    this.isCrashed = true;
    this.emit(new ViewCrashEvent());
  }

  public mount(host: HTMLElement): void {
    if (this.isClosed)
      return;
    this.record("mount");
    host.append(this.element);
    this.host = host;
    for (const resume of this.unmountedNavigations.splice(0))
      resume();
  }

  public async openLayerAsync<T>(load: () => Promise<Type<T>>): Promise<IWebViewLayer<T>> {
    const type: Type<T> = await load();
    if (this.isClosed)
      throw new Error(FakeWebView.CLOSED);
    if (this.layerFailure !== null)
      throw this.layerFailure;
    this.closeLayer?.();
    const element: HTMLElement = document.createElement("div");
    element.className = "fake-web-view-layer";
    element.style.position = "absolute";
    element.style.inset = "0";
    element.style.pointerEvents = "none";
    this.element.append(element);
    const componentRef: ComponentRef<T> = createComponent(type, { environmentInjector: TestBed.inject(EnvironmentInjector) });
    element.append(componentRef.location.nativeElement);
    const application: ApplicationRef = TestBed.inject(ApplicationRef);
    application.attachView(componentRef.hostView);
    const closed: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const close = (): void => {
      if (this.closeLayer !== close)
        return;
      this.closeLayer = null;
      this.layerElement = null;
      application.detachView(componentRef.hostView);
      componentRef.destroy();
      element.remove();
      closed.resolve();
    };
    this.closeLayer = close;
    this.layerElement = element;
    this.lastLayer = componentRef;
    this.layersOpened++;
    return { componentRef, closed: closed.promise, close };
  }

  public show(): void {
    this.setShown(true);
  }

  public hide(): void {
    this.setShown(false);
  }

  public answerPermissionAsync(question: string, answer: WebViewPermissionAnswer): Promise<boolean> {
    this.answers.push(`${question} ${answer}`);
    return this.answersPermission();
  }

  public answerSecurityKeyAsync(request: string, account: string | null): Promise<boolean> {
    this.keyAnswers.push(`${request} ${account ?? "cancelled"}`);
    return this.answersSecurityKey();
  }

  public answerAppLinkAsync(question: string, isOpened: boolean): Promise<boolean> {
    this.appAnswers.push(`${question} ${isOpened ? "opened" : "cancelled"}`);
    return this.answersAppLink();
  }

  public async setDownloadsAsync(choice: WebViewDownloads): Promise<void> {
    this.downloadChoices.push(choice);
    if (this.downloadChoiceFailure !== null)
      throw this.downloadChoiceFailure;
  }

  public async navigateAsync(url: string, options?: IWebViewNavigateOptions): Promise<WebViewNavigation> {
    this.record(`navigate ${url}`);
    this.firstZooms ??= this.zooms.at(-1) ?? null;
    if (options?.countsAsPress === true)
      this.asked.push(url);
    if (!Object.isUndefined(options) && "opensLocal" in options)
      this.openedLocal.push(url);
    if (!Object.isUndefined(options?.pageOrigin))
      this.led.push([url, options.pageOrigin, options.form ?? null]);
    if (options?.keepsAsking === true)
      this.keptAsking.push(url);
    if (options?.isOpening === true)
      this.openings.push(url);
    if (this.host === null)
      await new Promise<void>(resolve => this.unmountedNavigations.push(resolve));
    if (this.isClosed)
      throw new Error(FakeWebView.CLOSED);
    const script: NavigationScript = this.scripts.get(url) ?? { kind: "load", title: "" };
    this.isCrashed &&= script.kind === "refuse";
    switch (script.kind) {
      case "refuse":
        return WebViewValues.refused(new URL(url).origin, script.isUnreachable, script.isAppPort);
      case "fail":
        this.change({ address: url, isLoading: true });
        this.emit(new ViewLoadFailureEvent(url, script.code, script.description));
        this.change({ isLoading: false });
        return WebViewValues.started;
      case "pending":
        this.push(url);
        this.change({ ...this.place(url), title: "", isLoading: true });
        return WebViewValues.started;
      case "awaited":
        this.change({ isLoading: true });
        return WebViewValues.started;
      case "unheard":
        return WebViewValues.started;
      case "load":
        this.commit(url, script.title);
        return WebViewValues.started;
      case "redirect":
        if (script.isRefused === true || this.scripts.get(script.to)?.kind === "refuse")
          this.refuseRedirect(url, script.to);
        else
          this.commit(script.to, script.title, url);
        return WebViewValues.started;
    }
  }

  public async goBackAsync(): Promise<WebViewNavigation> {
    this.record("back");
    this.refuseUnmounted();
    return this.move(-1);
  }

  public async goForwardAsync(): Promise<WebViewNavigation> {
    this.record("forward");
    this.refuseUnmounted();
    return this.move(1);
  }

  public async reloadAsync(): Promise<WebViewNavigation> {
    this.record("reload");
    this.refuseUnmounted();
    if (!this.holdsForm)
      return this.isCrashed ? WebViewValues.noHistory : this.move(0);
    if (this.isShown)
      this.formQuestions++;
    else
      this.emitOther(WebViewEventKind.RequestRefused, { request: "box", origin: "https://gone.example" });
    return WebViewValues.started;
  }

  public async stopAsync(): Promise<WebViewNavigation> {
    this.record("stop");
    this.refuseUnmounted();
    if (this.index < 0)
      return WebViewValues.noHistory;
    this.change({ isLoading: false });
    return WebViewValues.started;
  }

  public async leaveFullScreenAsync(): Promise<void> {
    this.record("leaveFullScreen");
    this.isFullScreen = false;
  }

  public openDeveloperToolsAsync(): Promise<boolean> {
    this.record("openDeveloperTools");
    this.hasDeveloperTools = true;
    return Promise.resolve(true);
  }

  public closeDeveloperToolsAsync(): Promise<void> {
    this.record("closeDeveloperTools");
    this.hasDeveloperTools = false;
    return Promise.resolve();
  }

  public subscribe(listener: (event: WebViewEvent) => void): () => void {
    const subscription: (event: WebViewEvent) => void = t => listener(t);
    this.listeners.add(subscription);
    return () => this.listeners.delete(subscription);
  }

  public async sleepAsync(): Promise<WebViewSleepAnswer> {
    this.record("sleep");
    await this.sleepWait;
    if (!Object.isNull(this.awakeReason))
      return this.awakeReason;
    this.closeFromHost();
    return WebViewSleepAnswer.Asleep;
  }

  // As Noldova Desktop's, which learns that a page refuses to close only as it ends it.
  public async findAwakeReasonAsync(): Promise<WebViewSleepAnswer | null> {
    this.record("findAwakeReason");
    return this.awakeReason === WebViewSleepAnswer.RefusesToClose ? null : this.awakeReason;
  }

  public closeFromHost(): void {
    if (this.isClosed)
      return;
    this.closeLayer?.();
    this.emit(new ViewCloseEvent());
    this.end();
  }

  public close(): void {
    if (this.isClosed)
      return;
    this.calls.push("close");
    this.closeLayer?.();
    this.end();
  }

  private static createElement(): HTMLElement {
    const element: HTMLElement = document.createElement("div");
    element.className = "fake-web-view";
    element.style.position = "absolute";
    element.style.inset = "0";
    element.style.visibility = "hidden";
    // The page itself, which takes the focus as Noldova Desktop's does, but no Tab stop of its own here.
    const guest: HTMLElement = document.createElement("webview");
    guest.tabIndex = -1;
    element.append(guest);
    return element;
  }

  private setShown(isShown: boolean): void {
    if (this.isClosed)
      return;
    this.record(isShown ? "show" : "hide");
    this.isShown = isShown;
    this.element.style.visibility = isShown ? "visible" : "hidden";
  }

  private end(): void {
    this.isClosed = true;
    this.isShown = false;
    this.listeners.clear();
    this.element.remove();
    for (const resume of this.unmountedNavigations.splice(0))
      resume();
  }

  private refuseUnmounted(): void {
    if (this.host === null)
      throw new Error(FakeWebView.CLOSED);
  }

  private takeZoom(factor: number): number {
    const target: number = Math.min(Math.max(factor, FakeWebView.LEAST_ZOOM), FakeWebView.GREATEST_ZOOM);
    if (target !== this.factor) {
      this.factor = target;
      this.emit(new ViewZoomEvent(target));
    }
    return this.factor;
  }

  private record(call: string): void {
    if (this.isClosed)
      throw new Error(`The view is closed, so "${call}" was refused.`);
    if (this.failure !== null) {
      const failure: Error = this.failure;
      this.failure = null;
      throw failure;
    }
    this.calls.push(call);
  }

  private commit(url: string, title: string, start: string = url): void {
    this.change({ address: start, isLoading: true });
    this.push(url);
    this.change({ ...this.place(url), title, isLoading: false });
  }

  private refuseRedirect(url: string, to: string): void {
    this.change({ address: url, isLoading: true });
    this.emit(new ViewRefusalEvent(to, new URL(to).origin, true));
    this.emit(new ViewLoadFailureEvent(to, -20, "ERR_BLOCKED_BY_CLIENT"));
    this.change({ address: this.history[this.index] ?? "", isLoading: false });
  }

  private move(step: number): WebViewNavigation {
    const url: string | undefined = this.history[this.index + step];
    if (url === undefined)
      return WebViewValues.noHistory;
    if (this.scripts.get(url)?.kind === "refuse")
      return WebViewValues.refused(new URL(url).origin);
    this.isCrashed = false;
    this.index += step;
    this.change({ ...this.place(url), isLoading: true });
    this.change({ isLoading: false });
    return WebViewValues.started;
  }

  // As Noldova Desktop's own view, it shows an address without its user name and password.
  private static shown(url: string): string {
    return url.replace(/^(https?:\/\/)[^/?#]*@/u, "$1");
  }

  private push(url: string): void {
    this.history.splice(this.index + 1, this.history.length, FakeWebView.shown(url));
    this.index = this.history.length - 1;
  }

  private place(url: string): Pick<ViewStateEvent, "address" | "canGoBack" | "canGoForward"> {
    return { address: url, canGoBack: this.index > 0, canGoForward: this.index < this.history.length - 1 };
  }

  private change(values: Partial<Omit<ViewStateEvent, "kind">>): void {
    const { address, title, isLoading, canGoBack, canGoForward } = this.current;
    const next: ViewStateEvent = new ViewStateEvent(FakeWebView.shown(values.address ?? address), values.title ?? title, values.isLoading ?? isLoading, values.canGoBack ?? canGoBack,
      values.canGoForward ?? canGoForward);
    if (next.address === address && next.title === title && next.isLoading === isLoading && next.canGoBack === canGoBack && next.canGoForward === canGoForward)
      return;
    this.current = next;
    this.emit(next);
  }
}

export class FakeWebViews {
  public readonly webViews: FakeWindowWebViews = new FakeWindowWebViews();
  private readonly scripts: Map<string, NavigationScript> = new Map<string, NavigationScript>();
  private refusal: Error | null = null;
  private held: Promise<void> | null = null;

  public readonly views: FakeWebView[] = [];
  public readonly names: (string | null)[] = [];
  public readonly options: (IWebViewOpenOptions | undefined)[] = [];

  public constructor() {
    this.webViews.allow("onDownload");
    this.webViews.answer("downloadsAsync", () => Promise.resolve([]));
    this.webViews.answer("permissionsAsync", () => Promise.resolve([]));
    this.webViews.answer("openAsync", (pane, profileKey, options) => {
      this.names.push(options?.name ?? null);
      this.options.push(options);
      return this.openAsync(pane, profileKey);
    });
  }

  public script(url: string, script: NavigationScript): void {
    this.scripts.set(url, script);
  }

  public refuseNextOpen(error: Error): void {
    this.refusal = error;
  }

  public holdNextOpen(): () => void {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.held = promise;
    return resolve;
  }

  public async openAsync(pane: WebViewPane, profileKey: string): Promise<IWebViewHandle> {
    const held: Promise<void> | null = this.held;
    this.held = null;
    if (held !== null)
      await held;
    return this.create(profileKey, pane);
  }

  public open(profileKey: string, pane: WebViewPane = WebViewValues.page): FakeWebView {
    const view: FakeWebView = this.create(profileKey, pane);
    view.mount(document.createElement("div"));
    view.calls.splice(0);
    return view;
  }

  private create(profileKey: string, pane: WebViewPane): FakeWebView {
    if (this.refusal !== null) {
      const refusal: Error = this.refusal;
      this.refusal = null;
      throw refusal;
    }
    const view: FakeWebView = new FakeWebView(`view-${this.views.length + 1}`, pane, profileKey, this.scripts);
    this.views.push(view);
    return view;
  }
}
