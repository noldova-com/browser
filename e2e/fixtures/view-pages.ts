/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication } from "playwright/test";

import { HangLimits } from "./hang-limits.ts";
import { PageMove } from "./page-move.ts";

interface ITargetInfo {
  targetId: string;
  type: string;
  url: string;
}

interface IAccessibilityValue {
  value?: unknown;
}

interface IAccessibilityNode {
  ignored?: boolean;
  role?: IAccessibilityValue;
  name?: IAccessibilityValue;
}

interface IRoleNameRecord {
  role: string;
  name: string;
}

interface IAccessibilityTree {
  nodes: IAccessibilityNode[];
}

interface ITargets {
  targetInfos: ITargetInfo[];
}

interface IAttachToTarget {
  targetId: string;
  flatten: boolean;
}

interface IAttachedTarget {
  sessionId: string;
}

interface IDetachFromTarget {
  sessionId: string;
}

interface IRuntimeEvaluate {
  expression: string;
  returnByValue: boolean;
}

interface IRemoteObject {
  value?: unknown;
}

interface IRuntimeEvaluated {
  result: IRemoteObject;
}

interface IFrameTree {
  readonly frameTree: { readonly frame: { readonly id: string } };
}

interface IIsolatedWorld {
  readonly executionContextId: number;
}

interface IEvaluatedObject {
  readonly result: { readonly objectId: string };
}

interface IEventListeners {
  readonly listeners: readonly { readonly type: string }[];
}

interface IViewDebugger {
  sendCommand(method: "Page.getFrameTree"): Promise<IFrameTree>;
  sendCommand(method: "Page.createIsolatedWorld", params: { frameId: string; worldName: string }): Promise<IIsolatedWorld>;
  sendCommand(method: "Runtime.evaluate", params: { expression: string; contextId: number }): Promise<IEvaluatedObject>;
  sendCommand(method: "DOMDebugger.getEventListeners", params: { objectId: string }): Promise<IEventListeners>;
  sendCommand(method: "Accessibility.getFullAXTree"): Promise<IAccessibilityTree>;
  sendCommand(method: "Target.getTargets"): Promise<ITargets>;
  sendCommand(method: "Target.attachToTarget", params: IAttachToTarget): Promise<IAttachedTarget>;
  sendCommand(method: "Target.detachFromTarget", params: IDetachFromTarget): Promise<unknown>;
  sendCommand(method: "Runtime.evaluate", params: IRuntimeEvaluate, sessionId: string): Promise<IRuntimeEvaluated>;
  sendCommand(method: string, ...rest: unknown[]): Promise<unknown>;
  // The commands sent since `watchCommandsAtAsync` that have no answer yet, by the number of each in the order sent.
  pendingCommands?: Map<number, string>;
  on(event: "message", listener: (event: unknown, method: string) => void): void;
  removeListener(event: "message", listener: (event: unknown, method: string) => void): void;
}

interface IViewCookieFilter {
  readonly url: string;
}

interface IViewCookie {
  readonly name: string;
}

interface IViewCookies {
  get(filter: IViewCookieFilter): Promise<IViewCookie[]>;
}

interface IViewProtocol {
  isProtocolHandled(scheme: string): boolean;
}

interface IViewSession {
  readonly cookies: IViewCookies;
  readonly protocol: IViewProtocol;
  getStoragePath(): string | null;
}

interface IViewChooserSession {
  on(event: "select-usb-device" | "select-serial-port" | "select-hid-device", listener: () => void): void;
}

interface IViewNavigationStart {
  readonly url: string;
  readonly isMainFrame: boolean;
  readonly isSameDocument: boolean;
}

interface IViewFrame {
  readonly url: string;
  readonly parent: IViewFrame | null;
  readonly framesInSubtree: IViewFrame[];
  executeJavaScript(code: string): Promise<unknown>;
}

interface IViewHistoryEntry {
  readonly pageState?: string;
  readonly url: string;
}

interface IViewHistory {
  canGoBack(): boolean;
  canGoForward(): boolean;
  getActiveIndex(): number;
  getAllEntries(): readonly IViewHistoryEntry[];
}

interface IViewWheelEvent {
  readonly type: "mouseWheel";
  readonly x: number;
  readonly y: number;
  readonly deltaX: number;
  readonly deltaY: number;
  readonly wheelTicksY: number;
  readonly hasPreciseScrollingDeltas: boolean;
  readonly canScroll: boolean;
  readonly modifiers: string[];
}

interface IViewKeyEvent {
  readonly type: "keyDown" | "keyUp";
  readonly keyCode: string;
  readonly modifiers: string[];
}

interface IViewRendererGone {
  readonly reason: string;
}

interface IViewDeviceChoice {
  preventDefault(): void;
}

interface IWorldScript {
  readonly code: string;
}

interface IViewPageContents {
  readonly id: number;
  readonly mainFrame: IViewFrame;
  getType(): string;
  readonly session: IViewSession;
  readonly debugger: IViewDebugger;
  getURL(): string;
  getTitle(): string;
  isLoading(): boolean;
  reload(): void;
  readonly navigationHistory: IViewHistory;
  executeJavaScript(code: string, userGesture: boolean): Promise<unknown>;
  executeJavaScriptInIsolatedWorld(worldId: number, scripts: readonly IWorldScript[]): Promise<unknown>;
  getOSProcessId(): number;
  isCrashed(): boolean;
  sendInputEvent(event: IViewKeyEvent | IViewWheelEvent): void;
  on(event: "did-navigate", listener: (event: unknown, url: string) => void): void;
  on(event: "did-frame-navigate", listener: (event: unknown, url: string, code: number, status: string, isMainFrame: boolean, processId: number) => void): void;
  on(event: "did-fail-load", listener: (event: unknown, code: number, description: string, url: string, isMainFrame: boolean) => void): void;
  on(event: "render-process-gone", listener: (event: unknown, details: IViewRendererGone) => void): void;
  on(event: "did-start-navigation", listener: (details: IViewNavigationStart) => void): void;
  on(event: "destroyed", listener: () => void): void;
  on(event: "did-fail-provisional-load", listener: () => void): void;
  removeListener(event: "did-start-navigation" | "did-frame-navigate" | "did-fail-provisional-load" | "destroyed", listener: (...rest: never[]) => void): void;
  emit(event: "select-bluetooth-device", details: IViewDeviceChoice, devices: readonly IBluetoothDevice[], choose: (deviceId: string) => void): boolean;
}

interface IBluetoothDevice {
  readonly deviceId: string;
  readonly deviceName: string;
}

interface IAppWindow {
  readonly webContents: IViewPageContents;
}

interface IAppSurfacesRecord {
  windows: number;
  contents: string[];
}

interface IViewSessionRecord {
  url: string;
  storagePath: string | null;
  isDefault: boolean;
  isWindows: boolean;
}

interface IProtocolHandlersRecord {
  views: boolean[];
  windows: boolean[];
}

interface IBluetoothChoiceRecord {
  url: string;
  isTaken: boolean;
  deviceIds: string[];
}

interface IDownloadSessionRecord {
  url: string;
  isDownloading: boolean;
}

interface IChildTargetRecord {
  sessionId: string;
  url: string;
}

interface ICookieRequest {
  pageUrl: string;
  url: string;
}

interface IPageStateRequest {
  url: string;
  text: string;
}

interface IScriptRequest {
  url: string;
  code: string;
}

interface IFrameScriptRequest extends IScriptRequest {
  isMain: boolean;
}

interface IViewScriptRequest extends IScriptRequest {
  closesWithin: number;
}

interface IKeyRequest {
  url: string;
  keyCode: string;
  modifiers: readonly string[];
}

interface IHeldKeyRequest {
  url: string;
  keyCode: string;
  isHeld: boolean;
}

interface IWheelRequest {
  url: string;
  isUp: boolean;
  modifiers: readonly string[];
}

interface IButtonRequest {
  url: string;
  button: "back" | "forward";
}

interface IViewPageRecord {
  url: string;
  title: string;
  isLoading: boolean;
}

export class ViewPage {
  public readonly url: string;
  public readonly title: string;
  public readonly isLoading: boolean;

  public constructor(url: string, title: string, isLoading: boolean = false) {
    this.url = url;
    this.title = title;
    this.isLoading = isLoading;
  }
}

export class AppSurfaces {
  public readonly windows: number;
  public readonly contents: readonly string[];

  public constructor(windows: number, contents: readonly string[]) {
    this.windows = windows;
    this.contents = contents;
  }
}

export class ViewSession {
  public readonly url: string;
  public readonly storagePath: string | null;
  public readonly isDefault: boolean;
  public readonly isWindows: boolean;

  public constructor(url: string, storagePath: string | null, isDefault: boolean, isWindows: boolean) {
    this.url = url;
    this.storagePath = storagePath;
    this.isDefault = isDefault;
    this.isWindows = isWindows;
  }
}

export class ProtocolHandlers {
  public readonly views: readonly boolean[];
  public readonly windows: readonly boolean[];

  public constructor(views: readonly boolean[], windows: readonly boolean[]) {
    this.views = views;
    this.windows = windows;
  }
}

export class RoleName {
  public readonly role: string;
  public readonly name: string;

  public constructor(role: string, name: string) {
    this.role = role;
    this.name = name;
  }
}

export class BluetoothChoice {
  public readonly url: string;
  public readonly isTaken: boolean;
  public readonly deviceIds: readonly string[];

  public constructor(url: string, isTaken: boolean, deviceIds: readonly string[]) {
    this.url = url;
    this.isTaken = isTaken;
    this.deviceIds = deviceIds;
  }
}

export class DownloadSession {
  public readonly url: string;
  public readonly isDownloading: boolean;

  public constructor(url: string, isDownloading: boolean) {
    this.url = url;
    this.isDownloading = isDownloading;
  }
}

export class ChildTarget {
  public readonly sessionId: string;
  public readonly url: string;

  public constructor(sessionId: string, url: string) {
    this.sessionId = sessionId;
    this.url = url;
  }
}

export class ViewPages {
  private readonly application: ElectronApplication;

  private constructor(application: ElectronApplication) {
    this.application = application;
  }

  // Has each view that opens from now on turn its page events on only once it shows the address or `releasePageEventsAsync` runs, as on a busy
  // computer. With no address only the release ends it, and a view that has an address to open waits with that too.
  public async holdPageEventsAsync(url: string | null): Promise<void> {
    await this.application.evaluate(({ app }, address) => {
      const released = new Promise<void>(resolve => {
        globalThis.noldovaReleaseViews = resolve;
      });
      app.on("web-contents-created", (_event: unknown, contents: IViewPageContents) => {
        const shown = new Promise<void>(resolve => {
          void released.then(resolve);
          contents.on("did-navigate", (_navigation, current) => {
            if (current === address)
              resolve();
          });
        });
        const page = contents.debugger;
        const send = page.sendCommand.bind(page) as (method: string, ...rest: unknown[]) => Promise<unknown>;
        Object.assign(page, {
          sendCommand: async (method: string, ...rest: unknown[]): Promise<unknown> => {
            if (method === "Page.enable") {
              globalThis.noldovaHeldViews = (globalThis.noldovaHeldViews ?? 0) + 1;
              await shown;
            }
            return send(method, ...rest);
          }
        });
      });
    }, url);
  }

  public async releasePageEventsAsync(): Promise<void> {
    await this.application.evaluate(() => globalThis.noldovaReleaseViews?.());
  }

  // Has each open view count as loading from when its page at the address fails to load until just after its next reload, as on a slow
  // computer, where the person presses before the engine has loaded its own error page.
  public async holdFailedLoadAsync(url: string): Promise<void> {
    await this.application.evaluate(({ webContents }, address) => {
      const reloads: (string | null)[] = [];
      globalThis.noldovaHeldReloads = reloads;
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      for (const view of views) {
        const isLoading = view.isLoading.bind(view);
        const reload = view.reload.bind(view);
        let held: string | null = null;
        view.on("did-fail-load", (_event, _code, _description, failed, isMainFrame) => {
          if (isMainFrame && failed === address)
            held = failed;
        });
        Object.assign(view, {
          isLoading: (): boolean => held !== null || isLoading(),
          reload: (): void => {
            reloads.push(held);
            reload();
            // Noldova Desktop asks whether the page loads right after its reload, in the same step.
            setImmediate(() => {
              held = null;
            });
          }
        });
      }
    }, url);
  }

  // Each reload since `holdFailedLoadAsync`, by the address of the failed load it was held at, or null when none was held.
  public heldReloadsAsync(): Promise<readonly (string | null)[]> {
    return this.application.evaluate(() => globalThis.noldovaHeldReloads ?? []);
  }

  // How many views asked to turn their page events on since `holdPageEventsAsync`. Such a view is attached, so it goes to an address at once.
  public heldCountAsync(): Promise<number> {
    return this.application.evaluate(() => globalThis.noldovaHeldViews ?? 0);
  }

  public static async watchAsync(application: ElectronApplication): Promise<ViewPages> {
    await application.evaluate(({ app }) => {
      const commits: string[] = [];
      const frameCommits: string[] = [];
      const choosers: string[] = [];
      const log: string[] = [];
      const watched = new WeakSet<object>();
      globalThis.noldovaViewCommits = commits;
      globalThis.noldovaViewFrameCommits = frameCommits;
      globalThis.noldovaViewChoosers = choosers;
      globalThis.noldovaViewLog = log;
      app.on("web-contents-created", (_event: unknown, contents: IViewPageContents & { readonly session: IViewChooserSession }) => {
        if (contents.getType() !== "webview")
          return;
        const note = (text: string): void => {
          log.push(`${new Date().toISOString()} view ${contents.id} ${text}`);
        };
        note("created");
        contents.on("did-start-navigation", (details: IViewNavigationStart) => note(`starts ${details.url}${details.isMainFrame ? "" : " in a frame"}${details.isSameDocument ? " in the same document" : ""}`));
        contents.on("did-frame-navigate", (_navigated: unknown, url: string, code: number, _status: string, isMainFrame: boolean, processId: number) =>
          note(`commits ${url} ${String(code)}${isMainFrame ? "" : " in a frame"} in process ${String(processId)}`));
        contents.on("did-fail-load", (_failed: unknown, code: number, description: string, url: string, isMainFrame: boolean) =>
          note(`fails ${url} ${String(code)} ${description}${isMainFrame ? "" : " in a frame"}`));
        contents.on("render-process-gone", (_gone: unknown, details: IViewRendererGone) => note(`renderer gone, ${details.reason}`));
        contents.on("destroyed", () => note("destroyed"));
        if (!watched.has(contents.session)) {
          watched.add(contents.session);
          for (const name of ["select-usb-device", "select-serial-port", "select-hid-device"] as const)
            contents.session.on(name, () => {
              choosers.push(name);
            });
        }
        contents.on("did-navigate", (_navigated: unknown, url: string) => {
          commits.push(url);
        });
        contents.on("did-frame-navigate", (_navigated: unknown, url: string, _code: number, _status: string, isMainFrame: boolean) => {
          if (!isMainFrame)
            frameCommits.push(url);
        });
      });
    });
    return new ViewPages(application);
  }

  // The views' creations, navigation starts, commits with their frame's process, failed loads, ended renderers and destructions, each with
  // its time, for a failed test's attachment.
  public async takeLogAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => globalThis.noldovaViewLog?.splice(0) ?? []);
  }

  // The same lines, left in the log, so a test can wait for one an event writes.
  public async readLogAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => [...globalThis.noldovaViewLog ?? []]);
  }

  public async listAsync(): Promise<readonly ViewPage[]> {
    const records = await this.application.evaluate(({ webContents }): IViewPageRecord[] => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      return views.map(t => ({ url: t.getURL(), title: t.getTitle(), isLoading: t.isLoading() }));
    });
    return records.map(t => new ViewPage(t.url, t.title, t.isLoading));
  }

  public async surfacesAsync(): Promise<AppSurfaces> {
    const surfaces = await this.application.evaluate(({ BrowserWindow, webContents }): IAppSurfacesRecord => ({
      windows: BrowserWindow.getAllWindows().length,
      contents: webContents.getAllWebContents().map((t: IViewPageContents) => t.getType()).sort()
    }));
    return new AppSurfaces(surfaces.windows, surfaces.contents);
  }

  public async sessionsAsync(): Promise<readonly ViewSession[]> {
    const sessions = await this.application.evaluate(({ BrowserWindow, session, webContents }): IViewSessionRecord[] => {
      const windows: IViewSession[] = BrowserWindow.getAllWindows().map((t: IAppWindow) => t.webContents.session);
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      return views.map(t => ({ url: t.getURL(), storagePath: t.session.getStoragePath(), isDefault: t.session === session.defaultSession, isWindows: windows.includes(t.session) }));
    });
    return sessions.map(t => new ViewSession(t.url, t.storagePath, t.isDefault, t.isWindows));
  }

  // Has the engine refuse to clear what the sites of these views' sessions saved, as a locked file would.
  public async refuseClearingAsync(refuses: boolean): Promise<void> {
    await this.application.evaluate(({ webContents }, isRefused: boolean): void => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      for (const view of views)
        if (isRefused)
          Object.defineProperty(view.session, "clearStorageData", { configurable: true, value: () => Promise.reject(new Error("The test refuses the clearing.")) });
        else
          Reflect.deleteProperty(view.session, "clearStorageData");
    }, refuses);
  }

  public async viewCookiesAsync(pageUrl: string, url: string): Promise<readonly string[]> {
    return this.application.evaluate(async ({ webContents }, request: ICookieRequest): Promise<string[]> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.pageUrl}, not one.`);
      return (await view.session.cookies.get({ url: request.url })).map(t => t.name);
    }, { pageUrl, url });
  }

  public async appCookiesAsync(url: string): Promise<readonly string[]> {
    return this.application.evaluate(async ({ BrowserWindow, session }, href: string): Promise<string[]> => {
      const sessions: IViewSession[] = [session.defaultSession, ...BrowserWindow.getAllWindows().map((t: IAppWindow) => t.webContents.session)];
      return (await Promise.all(sessions.map(t => t.cookies.get({ url: href })))).flat().map(t => t.name);
    }, url);
  }

  public async protocolHandlersAsync(scheme: string): Promise<ProtocolHandlers> {
    const handlers = await this.application.evaluate(({ BrowserWindow, webContents }, name: string): IProtocolHandlersRecord => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      return {
        views: views.map(t => t.session.protocol.isProtocolHandled(name)),
        windows: BrowserWindow.getAllWindows().map((t: IAppWindow) => t.webContents.session.protocol.isProtocolHandled(name))
      };
    }, scheme);
    return new ProtocolHandlers(handlers.views, handlers.windows);
  }

  // Offers each view a Bluetooth device, as the engine does when a page asks for one, and gives each view's address, whether its contents
  // took the choice from the engine, and the device ids it chose.
  public async bluetoothChoicesAsync(): Promise<readonly BluetoothChoice[]> {
    const choices = await this.application.evaluate(({ webContents }): IBluetoothChoiceRecord[] => webContents.getAllWebContents()
      .filter((t: IViewPageContents) => t.getType() === "webview")
      .map((t: IViewPageContents): IBluetoothChoiceRecord => {
        const chosen: string[] = [];
        let isTaken = false;
        t.emit("select-bluetooth-device", { preventDefault: (): void => { isTaken = true; } }, [{ deviceId: "AA:BB:CC:DD:EE:FF", deviceName: "Headphones" }],
          (deviceId: string) => chosen.push(deviceId));
        return { url: t.getURL(), isTaken, deviceIds: chosen };
      }));
    return choices.map(t => new BluetoothChoice(t.url, t.isTaken, t.deviceIds));
  }

  public async downloadSessionsAsync(): Promise<readonly DownloadSession[]> {
    const sessions = await this.application.evaluate(({ webContents }): IDownloadSessionRecord[] => webContents.getAllWebContents()
      .filter((t: IViewPageContents) => t.getType() === "webview")
      .map((t: IViewPageContents): IDownloadSessionRecord => ({ url: t.getURL(), isDownloading: globalThis.noldovaDownloadSessions?.has(t.session) === true })));
    return sessions.map(t => new DownloadSession(t.url, t.isDownloading));
  }

  public async takeChoosersAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => globalThis.noldovaViewChoosers?.splice(0) ?? []);
  }

  public async takeCommitsAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => globalThis.noldovaViewCommits?.splice(0) ?? []);
  }

  public async takeFrameCommitsAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => globalThis.noldovaViewFrameCommits?.splice(0) ?? []);
  }

  // The addresses of the one view's Back and Forward list, without the empty page a new tab starts on.
  public async entriesAsync(): Promise<readonly string[]> {
    return this.application.evaluate(({ webContents }): readonly string[] => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views, not one.`);
      return view.navigationHistory.getAllEntries().map(t => t.url).filter(t => t !== "about:blank");
    });
  }

  public async canGoBackAsync(): Promise<boolean> {
    return this.application.evaluate(({ webContents }): boolean => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views, not one.`);
      return view.navigationHistory.canGoBack();
    });
  }

  public async canGoForwardAsync(): Promise<boolean> {
    return this.application.evaluate(({ webContents }): boolean => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views, not one.`);
      return view.navigationHistory.canGoForward();
    });
  }

  // Whether the state the view's page last committed to its history holds the text, as a form field's typed value, which the page
  // commits about a second after the change; Noldova Desktop restores a moved view's page from that state.
  public async holdsPageStateAsync(url: string, text: string): Promise<boolean> {
    return this.application.evaluate(({ webContents }, request: IPageStateRequest): boolean => {
      const view: IViewPageContents | undefined = webContents.getAllWebContents().find((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const state: string | undefined = view?.navigationHistory.getAllEntries()[view.navigationHistory.getActiveIndex()]?.pageState;
      return state !== undefined && Buffer.from(state, "base64").includes(Buffer.from(request.text, "utf16le"));
    }, { url, text });
  }

  public async attachChildAsync(url: string): Promise<ChildTarget> {
    const child = await this.application.evaluate(async ({ webContents }, frameUrl: string): Promise<IChildTargetRecord> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views, not one.`);
      const { targetInfos } = await view.debugger.sendCommand("Target.getTargets");
      const target = targetInfos.find(t => t.type === "iframe" && t.url === frameUrl);
      if (target === undefined)
        throw new Error(`The view has no child target at ${frameUrl}.`);
      const { sessionId } = await view.debugger.sendCommand("Target.attachToTarget", { targetId: target.targetId, flatten: true });
      const { result } = await view.debugger.sendCommand("Runtime.evaluate", { expression: "location.href", returnByValue: true }, sessionId);
      return { sessionId, url: String(result.value) };
    }, url);
    return new ChildTarget(child.sessionId, child.url);
  }

  public async detachChildAsync(sessionId: string): Promise<void> {
    await this.application.evaluate(async ({ webContents }, id: string): Promise<void> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views, not one.`);
      await view.debugger.sendCommand("Target.detachFromTarget", { sessionId: id });
    }, sessionId);
  }

  public async runAtAsync(url: string, script: string): Promise<string> {
    return this.application.evaluate(async ({ webContents }, request: IViewScriptRequest): Promise<string> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.url}, not one.`);
      // Electron's executeJavaScript never answers when its view is destroyed during the call, as a move between groups destroys the moved
      // page's old view. A closing view can also lose its page's frame just before it is destroyed, and Electron then refuses the call for
      // the frame's sake (#500), so such a refusal waits for the view's own end; when the view stays, it fails with the refusal itself.
      return new Promise<string>((resolve, reject) => {
        const closed = (): void => reject(new Error(`The view at ${request.url} closed.`));
        const settle = (give: () => void): void => {
          view.removeListener("destroyed", closed);
          give();
        };
        view.on("destroyed", closed);
        view.executeJavaScript(request.code, true).then(t => settle(() => resolve(String(t))), (error: unknown) => {
          if (String(error).includes("Render frame was disposed"))
            AbortSignal.timeout(request.closesWithin).addEventListener("abort", () => settle(() => reject(error)));
          else
            settle(() => reject(error));
        });
      });
    }, { url, code: script, closesWithin: HangLimits.VIEW_CLOSES_AFTER_ITS_FRAME_MS });
  }

  // Runs a script that moves the only view's page to another one, such as history.back() or a new location, and waits until it ran. Where
  // the view went is for the test to check. A move that must be refused runs through runAsync, since its page has to stay, except for an
  // address the engine refuses with an error page in the page's place, such as about:srcdoc, whose script runs here (#872).
  public async moveAsync(script: string): Promise<void> {
    await PageMove.untilRunAsync(this.runAsync(script));
  }

  // The same for the view at the URL.
  public async moveAtAsync(url: string, script: string): Promise<void> {
    await PageMove.untilRunAsync(this.runAtAsync(url, script));
  }

  // The text each frame inside the view at the URL shows, in the frames' order; a frame whose text can't be read gives its error.
  public async frameTextsAsync(url: string): Promise<readonly string[]> {
    return this.frameResultsAsync(url, "document.body?.innerText ?? \"\"");
  }

  // What the script gives in each frame inside the view at the URL, in the frames' order, as text; a frame whose result can't be read
  // gives its error.
  public async frameResultsAsync(url: string, script: string): Promise<readonly string[]> {
    return this.readFramesAsync(url, script, false);
  }

  // The same in the page itself, at once also while it is still loading, whose end runAsync waits for.
  public async runLoadingAsync(url: string, script: string): Promise<string> {
    return (await this.readFramesAsync(url, script, true)).join(", ");
  }

  private async readFramesAsync(url: string, script: string, isMain: boolean): Promise<readonly string[]> {
    return this.application.evaluate(async ({ webContents }, request: IFrameScriptRequest): Promise<string[]> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      // Electron's executeJavaScript on a frame never answers when the frame's document is replaced or removed during the call: a
      // committed navigation, a failed one, which commits its error page without a frame navigation, and a removal, which only the
      // view's debugger reports, since Desktop enables its Page domain. Each of those and the view's end make each read still open
      // unreadable, and a poll reads again.
      const readAsync = async (view: IViewPageContents, frame: IViewFrame): Promise<string> => new Promise<string>(resolve => {
        const finish = (text: string): void => {
          view.removeListener("did-start-navigation", started);
          view.removeListener("did-frame-navigate", committed);
          view.removeListener("did-fail-provisional-load", failed);
          view.removeListener("destroyed", closed);
          view.debugger.removeListener("message", removed);
          resolve(text);
        };
        const started = (details: IViewNavigationStart): void => {
          if (!details.isSameDocument)
            finish(`unreadable: the view started ${details.url}`);
        };
        const committed = (): void => finish("unreadable: a frame in the view navigated");
        const failed = (): void => finish("unreadable: a frame in the view failed to load");
        const closed = (): void => finish("unreadable: the view closed");
        const removed = (_event: unknown, method: string): void => {
          if (method === "Page.frameDetached")
            finish("unreadable: a frame in the view was removed");
        };
        view.on("did-start-navigation", started);
        view.on("did-frame-navigate", committed);
        view.on("did-fail-provisional-load", failed);
        view.on("destroyed", closed);
        view.debugger.on("message", removed);
        frame.executeJavaScript(request.code).then(t => finish(String(t)), (error: unknown) => finish(`unreadable: ${String(error)}`));
      });
      return Promise.all(views.flatMap(view => view.mainFrame.framesInSubtree.filter(t => (t.parent === null) === request.isMain).map(async frame => readAsync(view, frame))));
    }, { url, code: script, isMain });
  }

  // How many frames of the views show the engine's own PDF viewer.
  public async pdfViewerCountAsync(): Promise<number> {
    return this.application.evaluate(({ webContents }): number => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      return views.flatMap(t => t.mainFrame.framesInSubtree).filter(t => t.url.startsWith("chrome-extension://")).length;
    });
  }

  // The role and name of each node the engine's own accessibility tree of the view at the URL keeps, in its order.
  public async accessibilityNodesAsync(url: string): Promise<readonly RoleName[]> {
    const nodes = await this.application.evaluate(async ({ webContents }, pageUrl: string): Promise<IRoleNameRecord[]> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${pageUrl}, not one.`);
      const { nodes } = await view.debugger.sendCommand("Accessibility.getFullAXTree");
      return nodes.filter(t => t.ignored !== true).map(t => ({ role: String(t.role?.value ?? ""), name: String(t.name?.value ?? "") }));
    }, url);
    return nodes.map(t => new RoleName(t.role, t.name));
  }

  public async pressAtAsync(url: string, keyCode: string, modifiers: readonly string[]): Promise<void> {
    await this.application.evaluate(({ webContents }, request: IKeyRequest): void => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.url}, not one.`);
      for (const type of ["keyDown", "keyUp"] as const)
        view.sendInputEvent({ type, keyCode: request.keyCode, modifiers: [...request.modifiers] });
    }, { url, keyCode, modifiers });
  }

  // Holds a modifier down over the one view at the URL, or lets it go. On macOS the base listens to the wheel only over the view the mouse is on
  // and while Cmd is down, so this moves the mouse there first; `hearsWheelAtAsync` then says when it listens.
  public async holdKeyAtAsync(url: string, keyCode: "Control" | "Meta", isHeld: boolean): Promise<void> {
    await this.hoverAtAsync(url);
    await this.application.evaluate(({ webContents }, request: IHeldKeyRequest): void => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.url}, not one.`);
      view.sendInputEvent({ type: request.isHeld ? "keyDown" : "keyUp", keyCode: request.keyCode, modifiers: request.isHeld ? [request.keyCode.toLowerCase()] : [] });
    }, { url, keyCode, isHeld });
  }

  // Whether the base listens to the wheel in the one view at the URL, which it does on macOS alone, from its own isolated world of the page: the
  // engine opens a world of one name once for each page, so this reads the listeners of the base's world, not of a new one. The engine takes the
  // wheel to a new listener only once it has drawn a frame with it, so a yes comes after a picture of the page, which needs such a frame.
  public async hearsWheelAtAsync(url: string): Promise<boolean> {
    return this.application.evaluate(async ({ webContents }, pageUrl: string): Promise<boolean> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${pageUrl}, not one.`);
      const { frameTree } = await view.debugger.sendCommand("Page.getFrameTree");
      const { executionContextId } = await view.debugger.sendCommand("Page.createIsolatedWorld", { frameId: frameTree.frame.id, worldName: "noldova.wheel" });
      const { result } = await view.debugger.sendCommand("Runtime.evaluate", { expression: "window", contextId: executionContextId });
      const { listeners } = await view.debugger.sendCommand("DOMDebugger.getEventListeners", { objectId: result.objectId });
      const hears = listeners.some(t => t.type === "wheel");
      if (hears)
        await view.debugger.sendCommand("Page.captureScreenshot");
      return hears;
    }, url);
  }

  // Turns the wheel by one notch over the one view at the URL as the person does: Windows and Linux report no zoom for a turn sent through the
  // debugging protocol, as the window's own mouse in Playwright sends it.
  public async turnWheelAtAsync(url: string, isUp: boolean, modifiers: readonly string[]): Promise<void> {
    await this.application.evaluate(({ webContents }, request: IWheelRequest): void => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.url}, not one.`);
      const direction = request.isUp ? 1 : -1;
      view.sendInputEvent({ type: "mouseWheel", x: 60, y: 30, deltaX: 0, deltaY: 40 * direction, wheelTicksY: direction, hasPreciseScrollingDeltas: false, canScroll: true,
        modifiers: [...request.modifiers] });
    }, { url, isUp, modifiers });
  }

  // Moves the mouse over the one view at the URL, near its top left corner, which the engine keeps from a page until it painted.
  public async hoverAtAsync(url: string): Promise<void> {
    await this.application.evaluate(async ({ webContents }, pageUrl: string): Promise<void> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${pageUrl}, not one.`);
      await view.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: 60, y: 30 });
    }, url);
  }

  // Presses and lets go one of the mouse's side buttons over the one view at the URL, as the person's mouse does.
  public async pressSideButtonAtAsync(url: string, button: "back" | "forward"): Promise<void> {
    await this.application.evaluate(async ({ webContents }, request: IButtonRequest): Promise<void> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.url}, not one.`);
      for (const type of ["mousePressed", "mouseReleased"])
        await view.debugger.sendCommand("Input.dispatchMouseEvent", { type, x: 60, y: 30, button: request.button, clickCount: 1 });
    }, { url, button });
  }

  // From now on, keeps each command the base sends the one view at the URL until its answer comes, so a test can see
  // which calls wait on the page.
  public async watchCommandsAtAsync(url: string): Promise<void> {
    await this.application.evaluate(({ webContents }, pageUrl: string): void => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${pageUrl}, not one.`);
      const pending: Map<number, string> = new Map();
      const send = view.debugger.sendCommand.bind(view.debugger);
      let sent = 0;
      Object.defineProperty(view.debugger, "sendCommand", {
        configurable: true,
        value: (method: string, ...rest: unknown[]): Promise<unknown> => {
          sent += 1;
          const number: number = sent;
          pending.set(number, method);
          return send(method, ...rest).finally(() => pending.delete(number));
        }
      });
      view.debugger.pendingCommands = pending;
    }, url);
  }

  // The commands the base sent the one view at the URL since `watchCommandsAtAsync` that have no answer yet, each as its
  // number in the order sent and its method, such as "3 Page.captureScreenshot".
  public async pendingCommandsAtAsync(url: string): Promise<readonly string[]> {
    return this.application.evaluate(({ webContents }, pageUrl: string): string[] => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${pageUrl}, not one.`);
      const pending: Map<number, string> | undefined = view.debugger.pendingCommands;
      if (pending === undefined)
        throw new Error(`The commands to the view at ${pageUrl} aren't watched.`);
      return [...pending].map(([number, method]) => `${number} ${method}`);
    }, url);
  }

  // Ends the renderer of the one view at the URL, as a crash of its page would, by killing its process: on Linux,
  // Electron's `forcefullyCrashRenderer` only asks the renderer to crash, and a busy one was seen to keep running.
  // It kills only a live renderer's own process, never the app's or, through 0 or a negative number, a process group.
  public async crashAtAsync(url: string): Promise<void> {
    await this.application.evaluate(({ webContents }, pageUrl: string): void => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === pageUrl);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${pageUrl}, not one.`);
      if (view.isCrashed())
        throw new Error(`The view at ${pageUrl} has already crashed.`);
      const pid: number = view.getOSProcessId();
      if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid)
        throw new Error(`The view at ${pageUrl} has no renderer process of its own to end: ${pid}.`);
      process.kill(pid, "SIGKILL");
    }, url);
  }

  // Runs the script beside the page's own code, in a world of its own where the page's document has what the engine gives every page, also
  // what Noldova Desktop takes away from the page.
  public async runBesideAsync(url: string, script: string): Promise<string> {
    return this.application.evaluate(async ({ webContents }, request: IScriptRequest): Promise<string> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview" && t.getURL() === request.url);
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views at ${request.url}, not one.`);
      return String(await view.executeJavaScriptInIsolatedWorld(1077, [{ code: request.code }]));
    }, { url, code: script });
  }

  public async runAsync(script: string): Promise<string> {
    return this.application.evaluate(async ({ webContents }, code: string): Promise<string> => {
      const views: IViewPageContents[] = webContents.getAllWebContents().filter((t: IViewPageContents) => t.getType() === "webview");
      const [view] = views;
      if (views.length !== 1 || view === undefined)
        throw new Error(`The app has ${views.length} views, not one.`);
      return String(await view.executeJavaScript(code, true));
    }, script);
  }
}
