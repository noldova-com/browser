/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Exception, ExceptionOptions } from "@noldova/context.exceptions";
import type { WebViewAction, WebViewNavigation, WebViewZooms } from "@noldova/desktop.protocol";
import type { IWebViewFound, IWebViewHandle, IWindowPart, WebViewDismissal } from "@noldova/desktop.window";

/**
 * Why the pane didn't go to an address: the pane's or the runtime part's refusal, the protocol's `TypedAddressRefusal`
 * with the same values, `Failed` when the runtime part's request to allow the address failed, or `SearchFailed` or `SearchTooLong` for a search
 * that didn't start. `ExternalLinkFailed` is for a failed check of a link from another program.
 */
export declare const AddressRefusal: {
  /**
   * The text isn't a web address, value `"NotAnAddress"`.
   */
  readonly NotAnAddress: "NotAnAddress";

  /**
   * The address's scheme isn't http: or https:, value `"NotWeb"`.
   */
  readonly NotWeb: "NotWeb";

  /**
   * The address is too long to open, value `"TooLong"`.
   */
  readonly TooLong: "TooLong";

  /**
   * The address holds a user name or password, value `"Credentials"`.
   */
  readonly Credentials: "Credentials";

  /**
   * The address is on this computer or its network, and Settings doesn't name its site, value `"Local"`.
   */
  readonly Local: "Local";

  /**
   * Browser never opens the address, value `"NeverAllowed"`.
   */
  readonly NeverAllowed: "NeverAllowed";

  /**
   * A page, not the person, asked for an address on this computer or its network, in an app that is a browser, value `"LocalFromPage"`.
   */
  readonly LocalFromPage: "LocalFromPage";

  /**
   * The runtime part's request to allow the address failed, such as when the module's storage failed, value `"Failed"`.
   */
  readonly Failed: "Failed";

  /**
   * The request to check a link from another program failed, value `"ExternalLinkFailed"`.
   */
  readonly ExternalLinkFailed: "ExternalLinkFailed";

  /**
   * The runtime part's request to start a search failed, value `"SearchFailed"`.
   */
  readonly SearchFailed: "SearchFailed";

  /**
   * The words are too long to search for, value `"SearchTooLong"`.
   */
  readonly SearchTooLong: "SearchTooLong";
};

/**
 * One of {@link AddressRefusal}'s values.
 */
export declare type AddressRefusal = (typeof AddressRefusal)[keyof typeof AddressRefusal];

/**
 * What the pane shows for its page.
 */
export declare const PaneState: {
  /**
   * Before the pane's first navigation, and again once its first load ends without a page, value `"Empty"`.
   */
  readonly Empty: "Empty";

  /**
   * While a page loads, value `"Loading"`.
   */
  readonly Loading: "Loading";

  /**
   * Once the page has loaded, value `"Loaded"`.
   */
  readonly Loaded: "Loaded";

  /**
   * The load failed, value `"Failed"`.
   */
  readonly Failed: "Failed";

  /**
   * The origin check refused the navigation, value `"Refused"`.
   */
  readonly Refused: "Refused";

  /**
   * The page's process ended, value `"Crashed"`.
   */
  readonly Crashed: "Crashed";

  /**
   * Noldova Desktop gave the pane no view, or the host closed its view, so it can show no page, value `"Unavailable"`.
   */
  readonly Unavailable: "Unavailable";
};

/**
 * One of {@link PaneState}'s values.
 */
export declare type PaneState = (typeof PaneState)[keyof typeof PaneState];

/**
 * Why Noldova Desktop may have refused a navigation, as far as the window part can tell.
 */
export declare const RefusalCause: {
  /**
   * The app's browser never opens such an address, or the refusal came in an answer that doesn't say why, value `"Address"`.
   */
  readonly Address: "Address";

  /**
   * The sites the workspace allows leave the address out, value `"Sites"`.
   */
  readonly Sites: "Sites";

  /**
   * The tab may open the site, but its name wasn't found or leads to this computer or its network, value `"Name"`.
   */
  readonly Name: "Name";

  /**
   * The tab came back with an address on this computer or its network, which opens once the person asks for it, value `"Waiting"`.
   */
  readonly Waiting: "Waiting";
};

/**
 * One of {@link RefusalCause}'s values.
 */
export declare type RefusalCause = (typeof RefusalCause)[keyof typeof RefusalCause];

/**
 * The kinds of the events the pane follows, each the `kind` of one {@link ViewEvent}.
 */
export declare const ViewEventKind: {
  /**
   * The host closed the view, from Noldova Desktop's `Closed` event, value `"Closed"`.
   */
  readonly Closed: "Closed";

  /**
   * The page's address, title, loading or history changed, from the `State` event, value `"State"`.
   */
  readonly State: "State";

  /**
   * A load failed, from the `LoadFailed` event, value `"LoadFailed"`.
   */
  readonly LoadFailed: "LoadFailed";

  /**
   * The origin check refused a navigation, from the `NavigationRefused` event, value `"NavigationRefused"`.
   */
  readonly NavigationRefused: "NavigationRefused";

  /**
   * The page's process ended, from the `Crashed` event, value `"Crashed"`.
   */
  readonly Crashed: "Crashed";

  /**
   * A profile's data was cleared, from the `ProfileCleared` event, value `"ProfileCleared"`.
   */
  readonly ProfileCleared: "ProfileCleared";

  /**
   * The host refused something the page asked for, from the `RequestRefused` event, value `"RequestRefused"`.
   */
  readonly RequestRefused: "RequestRefused";

  /**
   * The page asked for a new window, from the `NewWindowRequested` event, value `"NewWindowRequested"`.
   */
  readonly NewWindowRequested: "NewWindowRequested";

  /**
   * The person pressed one of the pane's keys in the page, from the `Key` event, value `"Key"`.
   */
  readonly Key: "Key";

  /**
   * The person asked for the page before or after, from the `History` event, value `"History"`.
   */
  readonly History: "History";

  /**
   * The view's zoom changed, from the `Zoom` event, value `"Zoom"`.
   */
  readonly Zoom: "Zoom";

  /**
   * The page's icon changed, from the `Favicon` event, value `"Favicon"`.
   */
  readonly Favicon: "Favicon";

  /**
   * The page got the files or the folder the person chose or dropped on it, from the `FilesGiven` event, value `"FilesGiven"`.
   */
  readonly FilesGiven: "FilesGiven";
};

/**
 * One of {@link ViewEventKind}'s values.
 */
export declare type ViewEventKind = (typeof ViewEventKind)[keyof typeof ViewEventKind];

/**
 * An event the host sends about a pane's page; each kind is its own class, whose `kind` names it, and each gives the pane's status after it
 * and tells the pane's {@link PaneHearing} of it.
 *
 * @remarks
 * The pane reads them from Noldova Desktop's `WebViewEvent`; it follows no other kind.
 */
export declare abstract class ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public abstract readonly kind: ViewEventKind;

  /**
   * Gives the pane's status after this event, as {@link PaneStatus.apply} does.
   *
   * @param status The status before the event.
   * @param keepsToList Whether the pane's page opens only its workspace's sites, which a refusal's {@link PaneStatus.refusalCause} depends on; `true` by default.
   * @returns The new status; this same status when the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, type ViewEvent } from "@noldova/browser.window";
   *
   * function after(event: ViewEvent): PaneStatus {
   *   return event.applyTo(PaneStatus.empty);
   * }
   * ```
   */
  public abstract applyTo(status: PaneStatus, keepsToList?: boolean): PaneStatus;

  /**
   * Tells the pane's hearing of this event: the listeners of its kind, or the status it changes.
   *
   * @param hearing The pane's hearing, which its {@link PaneController} keeps.
   * @example
   * ```ts
   * import type { PaneHearing, ViewEvent } from "@noldova/browser.window";
   *
   * function hear(event: ViewEvent, hearing: PaneHearing): void {
   *   event.followIn(hearing);
   * }
   * ```
   */
  public abstract followIn(hearing: PaneHearing): void;
}

/**
 * The host closed the view; it sends no more events and refuses every call.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `Closed` web view event.
 */
export declare class ViewCloseEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.Closed;

  /**
   * Makes the event.
   *
   * @example
   * ```ts
   * import { ViewCloseEvent } from "@noldova/browser.window";
   *
   * const closed: ViewCloseEvent = new ViewCloseEvent();
   * ```
   */
  public constructor();

  /**
   * Gives {@link PaneStatus.unavailable}, whatever the status before.
   *
   * @returns {@link PaneStatus.unavailable}.
   * @example
   * ```ts
   * import { PaneStatus, ViewCloseEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewCloseEvent().applyTo();
   * ```
   */
  public applyTo(): PaneStatus;

  /**
   * Tells the hearing to change the pane's status by this event, as {@link PaneHearing.change} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewCloseEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewCloseEvent().followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The page's process ended unexpectedly; the view stays empty until it is navigated or reloaded.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `Crashed` web view event.
 */
export declare class ViewCrashEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.Crashed;

  /**
   * Makes the event.
   *
   * @example
   * ```ts
   * import { ViewCrashEvent } from "@noldova/browser.window";
   *
   * const crashed: ViewCrashEvent = new ViewCrashEvent();
   * ```
   */
  public constructor();

  /**
   * Gives the status of a crashed page, as {@link PaneStatus.crash} does.
   *
   * @param status The status before the event.
   * @returns The crashed status.
   * @example
   * ```ts
   * import { PaneStatus, ViewCrashEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewCrashEvent().applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing to change the pane's status by this event, as {@link PaneHearing.change} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewCrashEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewCrashEvent().followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The person asked for the page before or after, with the mouse's side buttons, the system's keys for back and forward or a swipe.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `History` web view event, which the host sends once per press since the module's `webViews.json`
 * declares `history`; an agent's press never sends it. Nothing has moved yet: the pane goes back or forward as its toolbar's buttons do.
 */
export declare class ViewHistoryEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.History;

  /**
   * Whether the person asked for the page before, `Back`, or after, `Forward`.
   */
  public readonly action: WebViewAction.Back | WebViewAction.Forward;

  /**
   * Makes the event.
   *
   * @param action `Back` or `Forward`.
   * @example
   * ```ts
   * import { ViewHistoryEvent } from "@noldova/browser.window";
   * import { WebViewAction } from "@noldova/desktop.protocol";
   *
   * const back: ViewHistoryEvent = new ViewHistoryEvent(WebViewAction.Back);
   * ```
   */
  public constructor(action: WebViewAction.Back | WebViewAction.Forward);

  /**
   * Gives the status unchanged: the pane's status follows the page once it moves.
   *
   * @param status The status before the event.
   * @returns This same status: the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewHistoryEvent } from "@noldova/browser.window";
   * import { WebViewAction } from "@noldova/desktop.protocol";
   *
   * const after: PaneStatus = new ViewHistoryEvent(WebViewAction.Back).applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing's history listeners of the press, as {@link PaneHearing.moveInHistory} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewHistoryEvent } from "@noldova/browser.window";
   * import { WebViewAction } from "@noldova/desktop.protocol";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewHistoryEvent(WebViewAction.Back).followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * One of the pane's keys that the person pressed in the page, such as reload on Ctrl+R or F5.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `Key` web view event, which the host sends for the keys the module declares in its
 * `webViews.json`; an agent's key events never send it.
 */
export declare class ViewKeyEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.Key;

  /**
   * The key's name in `webViews.json`: `reload`, `newPage`, `reopen`, `focusAddress`, `find`, `resetZoom` or `developerTools`.
   */
  public readonly name: string;

  /**
   * Makes the event.
   *
   * @param name The key's name in `webViews.json`.
   * @example
   * ```ts
   * import { ViewKeyEvent } from "@noldova/browser.window";
   *
   * const reload: ViewKeyEvent = new ViewKeyEvent("reload");
   * ```
   */
  public constructor(name: string);

  /**
   * Gives the status unchanged: a key changes nothing shown.
   *
   * @param status The status before the event.
   * @returns This same status: the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewKeyEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewKeyEvent("reload").applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing's key listeners of the key, as {@link PaneHearing.pressKey} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewKeyEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewKeyEvent("reload").followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The page's new icon, which its tab shows as its image, or none.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `Favicon` web view event, which only the window part gets. Desktop reports each document's
 * first result and subsequent changes. The pane ignores images without a `data:image` URL.
 */
export declare class ViewFaviconEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.Favicon;

  /**
   * The icon as a `data:image` URL, a PNG of at most 64 by 64 pixels from Noldova Desktop, or null when the page has none or none could be read.
   */
  public readonly image: string | null;

  /**
   * Makes the event.
   *
   * @param image The icon as a `data:image` URL, or null for none.
   * @example
   * ```ts
   * import { ViewFaviconEvent } from "@noldova/browser.window";
   *
   * const changed: ViewFaviconEvent = new ViewFaviconEvent("data:image/png;base64,iVBORw0KGgo=");
   * ```
   */
  public constructor(image: string | null);

  /**
   * Gives the status unchanged: an icon changes nothing the pane shows.
   *
   * @param status The status before the event.
   * @returns This same status: the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewFaviconEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewFaviconEvent(null).applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing the page's new icon, as {@link PaneHearing.showFavicon} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewFaviconEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewFaviconEvent(null).followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The page got the files or the folder the person chose or dropped on it.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `FilesGiven` web view event, which never says which files or how many.
 */
export declare class ViewFilesEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.FilesGiven;

  /**
   * Makes the event.
   *
   * @example
   * ```ts
   * import { ViewFilesEvent } from "@noldova/browser.window";
   *
   * const given: ViewFilesEvent = new ViewFilesEvent();
   * ```
   */
  public constructor();

  /**
   * Gives the status without the refusal of a file or a folder, as {@link PaneStatus.takeFiles} does.
   *
   * @param status The status before the event.
   * @returns The status after the event.
   * @example
   * ```ts
   * import { PaneStatus, ViewFilesEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewFilesEvent().applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing to change the pane's status by this event, as {@link PaneHearing.change} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewFilesEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewFilesEvent().followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The view's new zoom, which the pane's calls, the person's keys or the wheel set.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `Zoom` web view event, which only the window part gets; the view keeps its zoom across its navigations.
 */
export declare class ViewZoomEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.Zoom;

  /**
   * The zoom as a factor, 1 for 100%, from 0.25 to 5.
   */
  public readonly factor: number;

  /**
   * Whether the zoom came with a page of another site, as the zoom kept for that site or the usual one, and not from the person or a call.
   */
  public readonly isBySite: boolean;

  /**
   * Makes the event.
   *
   * @param factor The zoom as a factor, 1 for 100%.
   * @param isBySite Whether the zoom came with a page of another site; false by default.
   * @example
   * ```ts
   * import { ViewZoomEvent } from "@noldova/browser.window";
   *
   * const zoomed: ViewZoomEvent = new ViewZoomEvent(1.25);
   * ```
   */
  public constructor(factor: number, isBySite?: boolean);

  /**
   * Gives the status unchanged: a zoom changes nothing shown.
   *
   * @param status The status before the event.
   * @returns This same status: the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewZoomEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewZoomEvent(1.25).applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing the view's new zoom, as {@link PaneHearing.zoomTo} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewZoomEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewZoomEvent(1.25).followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * A load of the page failed.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `LoadFailed` web view event.
 */
export declare class ViewLoadFailureEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.LoadFailed;

  /**
   * The address that failed to load.
   */
  public readonly address: string;

  /**
   * The engine's code for the failure, such as `-105`.
   */
  public readonly code: number;

  /**
   * The engine's description of the failure, such as `ERR_NAME_NOT_RESOLVED`.
   */
  public readonly description: string;

  /**
   * Makes the event.
   *
   * @param address The address that failed to load.
   * @param code The engine's code for the failure.
   * @param description The engine's description of the failure.
   * @example
   * ```ts
   * import { ViewLoadFailureEvent } from "@noldova/browser.window";
   *
   * const failed: ViewLoadFailureEvent = new ViewLoadFailureEvent("https://www.example.com/", -105, "ERR_NAME_NOT_RESOLVED");
   * ```
   */
  public constructor(address: string, code: number, description: string);

  /**
   * Gives the status of the failed load, as {@link PaneStatus.fail} does.
   *
   * @param status The status before the event.
   * @returns The failed status.
   * @example
   * ```ts
   * import { PaneStatus, ViewLoadFailureEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewLoadFailureEvent("https://www.example.com/", -105, "ERR_NAME_NOT_RESOLVED").applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing of the failed load, as {@link PaneHearing.fail} does: it changes the status unless it ends a load the origin check refused.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewLoadFailureEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewLoadFailureEvent("https://www.example.com/", -105, "ERR_NAME_NOT_RESOLVED").followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * A page asked for a new window, such as a link with `target="_blank"` or a script's `window.open`.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `NewWindowRequested` web view event, which the module takes because its `webViews.json` says
 * `"newWindows": true`.
 */
export declare class ViewNewWindowEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.NewWindowRequested;

  /**
   * The address the page asked for, resolved against the page.
   */
  public readonly address: string;

  /**
   * Whether the person's own key, mouse button or touch reached the view in the last 5 seconds, as the host judges it.
   */
  public readonly hadRecentInput: boolean;

  /**
   * The origin of the referrer the engine would send, or `null` when it sends none.
   */
  public readonly origin: string | null;

  /**
   * Whether the engine asked for a background tab, its disposition `background-tab`, as for a middle or Ctrl click on a link, or Cmd
   * click on macOS, and for a script's `window.open` that runs in such a click's events, which takes the click's disposition; false for
   * a link's `target="_blank"`, a script's `window.open` in other input and an event without a disposition. So it doesn't say that the
   * person chose the address.
   */
  public readonly isBackgroundTab: boolean;

  /**
   * Whether the request used the activation of the person's own press in the view, Noldova Desktop's `fromPress`: one request per press,
   * within 5 seconds, as a browser's popup rule allows; false for the second request of the same press, for input an agent relayed and
   * for an event without it.
   */
  public readonly isFromPress: boolean;

  /**
   * Whether the request is a link's own activation by the person's press in the view, Noldova Desktop's `fromLink`, such as their middle
   * or Ctrl click on a link: so the person chose the address. False for a page's handler's `window.open`, even in that press, for input an
   * agent relayed and for an event without it.
   */
  public readonly isFromLink: boolean;

  /**
   * The id of the form the page sends to the address, on this computer or its network, which Noldova Desktop keeps for the tab that opens it; `null`
   * for any other request.
   */
  public readonly form: string | null;

  /**
   * Makes the event.
   *
   * @param address The address the page asked for.
   * @param hadRecentInput Whether the person's own input reached the view in the last 5 seconds.
   * @param origin The origin of the referrer, or `null`.
   * @param isBackgroundTab Whether the engine asked for a background tab; false when left out.
   * @param isFromPress Whether the request used the person's press; false when left out.
   * @param isFromLink Whether the request is a link's own activation by the person's press; false when left out.
   * @param form The id of the form the page sends to the address, or `null`; `null` when left out.
   * @example
   * ```ts
   * import { ViewNewWindowEvent } from "@noldova/browser.window";
   *
   * const asked: ViewNewWindowEvent = new ViewNewWindowEvent("https://www.example.com/", true, "https://docs.example.com");
   * ```
   */
  public constructor(address: string, hadRecentInput: boolean, origin: string | null, isBackgroundTab?: boolean, isFromPress?: boolean, isFromLink?: boolean,
    form?: string | null);

  /**
   * Gives the status unchanged: the pane offers a new window only through {@link PaneController.offerPopup}.
   *
   * @param status The status before the event.
   * @returns This same status: the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewNewWindowEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewNewWindowEvent("https://www.example.com/", true, "https://docs.example.com").applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing's new-window listeners of the request, as {@link PaneHearing.openWindow} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewNewWindowEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewNewWindowEvent("https://www.example.com/", true, "https://docs.example.com").followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The view's profile was cleared of its cookies, storage and cache, and the view's pending calls ended.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `ProfileCleared` web view event.
 */
export declare class ViewProfileClearedEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.ProfileCleared;

  /**
   * The key of the profile that was cleared.
   */
  public readonly profileKey: string;

  /**
   * Makes the event.
   *
   * @param profileKey The key of the profile that was cleared.
   * @example
   * ```ts
   * import { ViewProfileClearedEvent } from "@noldova/browser.window";
   *
   * const cleared: ViewProfileClearedEvent = new ViewProfileClearedEvent("workspace-1");
   * ```
   */
  public constructor(profileKey: string);

  /**
   * Gives the status unchanged: a cleared profile changes nothing shown.
   *
   * @param status The status before the event.
   * @returns This same status: the event changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewProfileClearedEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewProfileClearedEvent("workspace-1").applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing to change the pane's status by this event, as {@link PaneHearing.change} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewProfileClearedEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewProfileClearedEvent("workspace-1").followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The origin check refused a navigation of the page, such as a link or a redirect; the page stays where it was.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `NavigationRefused` web view event.
 */
export declare class ViewRefusalEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.NavigationRefused;

  /**
   * The address the check refused.
   */
  public readonly address: string;

  /**
   * The address's origin, as the URL standard writes it.
   */
  public readonly origin: string;

  /**
   * Whether a redirect led to the address.
   */
  public readonly isRedirect: boolean;

  /**
   * Whether the person's own click on a link in the view started the navigation, Noldova Desktop's `fromPress`; false for a page's script,
   * a redirect, input an agent relayed and an event without it.
   */
  public readonly isFromPress: boolean;

  /**
   * Whether the tab may open the site, but its name wasn't found or leads to this computer or its network, Noldova Desktop's `isUnreachable`;
   * false for an event without it.
   */
  public readonly isUnreachable: boolean;

  /**
   * Makes the event.
   *
   * @param address The address the check refused.
   * @param origin The address's origin, as the URL standard writes it.
   * @param isRedirect Whether a redirect led to the address.
   * @param isFromPress Whether the person's own click on a link started the navigation; false when left out.
   * @param isUnreachable Whether the tab may open the site and only its name was the reason; false when left out.
   * @example
   * ```ts
   * import { ViewRefusalEvent } from "@noldova/browser.window";
   *
   * const refused: ViewRefusalEvent = new ViewRefusalEvent("https://www.example.com/", "https://www.example.com", false);
   * ```
   */
  public constructor(address: string, origin: string, isRedirect: boolean, isFromPress?: boolean, isUnreachable?: boolean);

  /**
   * Gives the status with this origin refused, as {@link PaneStatus.refuse} does; when the pane isn't loading, the refusal holds the page's load.
   *
   * @param status The status before the event.
   * @param keepsToList Whether the pane's page opens only its workspace's sites, which a refusal's {@link PaneStatus.refusalCause} depends on; `true` by default.
   * @returns The refused status; this same status when it was already refused for that origin, had no refused address, held the same load and was
   * refused for the same {@link PaneStatus.refusalCause}.
   * @example
   * ```ts
   * import { PaneStatus, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewRefusalEvent("https://www.example.com/", "https://www.example.com", false).applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus, keepsToList?: boolean): PaneStatus;

  /**
   * Tells the hearing of the refusal, as {@link PaneHearing.refuse} does: a refused redirect asks the redirect listeners first, and a
   * navigation the person's click started asks the press listeners first.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewRefusalEvent("https://www.example.com/", "https://www.example.com", false).followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The host refused something the page asked for, such as a download or a new window, without asking anyone.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `RequestRefused` web view event.
 */
export declare class ViewRequestRefusalEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.RequestRefused;

  /**
   * What the host refused.
   */
  public readonly request: RefusedRequest;

  /**
   * The origin of the page that asked, as the URL standard writes it.
   */
  public readonly origin: string;

  /**
   * Makes the event.
   *
   * @param request What the host refused.
   * @param origin The origin of the page that asked, as the URL standard writes it.
   * @example
   * ```ts
   * import { RefusedRequest, ViewRequestRefusalEvent } from "@noldova/browser.window";
   *
   * const refused: ViewRequestRefusalEvent = new ViewRequestRefusalEvent(RefusedRequest.Download, "https://www.example.com");
   * ```
   */
  public constructor(request: RefusedRequest, origin: string);

  /**
   * Gives the status with this request refused, as {@link PaneStatus.refuseRequest} does.
   *
   * @param status The status before the event.
   * @returns The new status; this same status when it already showed that request.
   * @example
   * ```ts
   * import { PaneStatus, RefusedRequest, ViewRequestRefusalEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewRequestRefusalEvent(RefusedRequest.Download, "https://www.example.com").applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing to change the pane's status by this event, as {@link PaneHearing.change} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, RefusedRequest, ViewRequestRefusalEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewRequestRefusalEvent(RefusedRequest.Download, "https://www.example.com").followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * The page's address, title, loading or history changed, by a navigation, a redirect, a move through the history or a stop.
 *
 * @remarks
 * The pane reads it from Noldova Desktop's `State` web view event.
 * The host sends it whenever any of its values changes.
 */
export declare class ViewStateEvent extends ViewEvent {
  /**
   * Names this event's kind among the {@link ViewEvent} classes.
   */
  public readonly kind: typeof ViewEventKind.State;

  /**
   * The page's address as the engine reports it; empty before the first load.
   */
  public readonly address: string;

  /**
   * The page's title, which is the page's own text and untrusted; empty when it has none.
   */
  public readonly title: string;

  /**
   * Whether the page is loading.
   */
  public readonly isLoading: boolean;

  /**
   * Whether the history has an entry to go back to.
   */
  public readonly canGoBack: boolean;

  /**
   * Whether the history has an entry to go forward to.
   */
  public readonly canGoForward: boolean;

  /**
   * Whether the page is a PDF that shows nothing, since an agent used the view when it loaded.
   */
  public readonly isPdfHidden: boolean;

  /**
   * Makes the event.
   *
   * @param address The page's address; empty before the first load.
   * @param title The page's title; empty when it has none.
   * @param isLoading Whether the page is loading.
   * @param canGoBack Whether the history has an entry to go back to.
   * @param canGoForward Whether the history has an entry to go forward to.
   * @param isPdfHidden Whether the page is a PDF that shows nothing, since an agent used the view when it loaded; false when left out.
   * @example
   * ```ts
   * import { ViewStateEvent } from "@noldova/browser.window";
   *
   * const loaded: ViewStateEvent = new ViewStateEvent("https://www.example.com/", "Example", false, true, false);
   * ```
   */
  public constructor(address: string, title: string, isLoading: boolean, canGoBack: boolean, canGoForward: boolean, isPdfHidden?: boolean);

  /**
   * Gives the status the page's state shows, as {@link PaneStatus.show} does.
   *
   * @param status The status before the event.
   * @returns The new status.
   * @example
   * ```ts
   * import { PaneStatus, ViewStateEvent } from "@noldova/browser.window";
   *
   * const after: PaneStatus = new ViewStateEvent("https://www.example.com/", "Example", false, true, false).applyTo(PaneStatus.empty);
   * ```
   */
  public applyTo(status: PaneStatus): PaneStatus;

  /**
   * Tells the hearing of the page's state, as {@link PaneHearing.show} does.
   *
   * @param hearing The pane's hearing.
   * @example
   * ```ts
   * import { PaneHearing, ViewStateEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * new ViewStateEvent("https://www.example.com/", "Example", false, true, false).followIn(hearing);
   * ```
   */
  public followIn(hearing: PaneHearing): void;
}

/**
 * What the host refuses for a page without asking anyone.
 *
 * @remarks
 * The kinds of Noldova Desktop's `RequestRefused` web view event, as the pane reads them by the names that event writes.
 */
export declare const RefusedRequest: {
  /**
   * A download, which Noldova Desktop's `RequestRefused` event names `download`; value `"Download"`.
   */
  readonly Download: "Download";

  /**
   * A new window, named `newWindow`; value `"NewWindow"`.
   */
  readonly NewWindow: "NewWindow";

  /**
   * A site permission, such as the camera or the location, named `permission`; value `"Permission"`.
   */
  readonly Permission: "Permission";

  /**
   * A file from this computer that the page got neither chosen nor dropped, named `fileChooser`; value `"FileChooser"`.
   */
  readonly FileChooser: "FileChooser";

  /**
   * A folder the person dropped on the page, named `droppedFolder`; value `"DroppedFolder"`.
   */
  readonly DroppedFolder: "DroppedFolder";

  /**
   * A folder for a part of the page that belongs to no site, named `folderWithoutSite`; value `"FolderWithoutSite"`.
   */
  readonly FolderWithoutSite: "FolderWithoutSite";

  /**
   * A sign-in dialog, named `authentication`; value `"Authentication"`.
   */
  readonly Authentication: "Authentication";

  /**
   * A certificate the host didn't accept, named `certificate`; value `"Certificate"`.
   */
  readonly Certificate: "Certificate";

  /**
   * A page shown inside another page, named `nestedView`; value `"NestedView"`.
   */
  readonly NestedView: "NestedView";

  /**
   * The site a pop-up of the page was closed for, since the page's tab doesn't allow it; the notice names it and can allow it; the pane's own, which no
   * `RequestRefused` event names; value `"PopupSite"`.
   */
  readonly PopupSite: "PopupSite";

  /**
   * The page's site, which the person chose to always allow pop-ups from, when Settings didn't take it; the pane's own, which no `RequestRefused`
   * event names; value `"PopupSites"`.
   */
  readonly PopupSites: "PopupSites";

  /**
   * Whether ads are blocked on the page's site, when Settings didn't take the person's choice; the pane's own, which no `RequestRefused`
   * event names; value `"UnblockedSites"`.
   */
  readonly UnblockedSites: "UnblockedSites";

  /**
   * Whether cross-site tracking is stopped on the page's site, when Settings didn't take the person's choice; the pane's own, which no
   * `RequestRefused` event names; value `"TrackingSites"`.
   */
  readonly TrackingSites: "TrackingSites";

  /**
   * What the person chose for the page's site in Site details, when it couldn't be kept; the pane's own, which no `RequestRefused` event names;
   * value `"SitePermissions"`.
   */
  readonly SitePermissions: "SitePermissions";

  /**
   * The camera or the microphone, which the person allowed the page and the system doesn't let the app use, named `systemPermission`; value
   * `"SystemPermission"`.
   */
  readonly SystemPermission: "SystemPermission";
};

/**
 * One of {@link RefusedRequest}'s values.
 */
export declare type RefusedRequest = (typeof RefusedRequest)[keyof typeof RefusedRequest];

/**
 * What led a tab to an address when a page chose it, not the person. An app that is a browser then opens an address on this computer or its network as
 * other browsers do for another site's page.
 */
export declare class PageLead {
  /**
   * The origin of the page that chose the address, or `null` when it isn't known.
   */
  public readonly origin: string | null;

  /**
   * The id of the form the page sends to the address, or `null`.
   */
  public readonly form: string | null;

  /**
   * Makes the lead.
   *
   * @param origin The origin of the page that chose the address, or `null`.
   * @param form The id of the form the page sends to the address, or `null`; `null` when left out.
   * @example
   * ```ts
   * import { PageLead } from "@noldova/browser.window";
   *
   * const lead: PageLead = new PageLead("https://www.example.com");
   * ```
   */
  public constructor(origin: string | null, form?: string | null);
}

/**
 * A new window a page asked for without a press of the person's, which the address bar's Pop-up blocked offers to open as a tab.
 */
export declare class PopupOffer {
  /**
   * The address the page asked for.
   */
  public readonly address: string;

  /**
   * The origin of the referrer, or `null` when the engine sends none.
   */
  public readonly origin: string | null;

  /**
   * The id of the form the page sends to the address, or `null`.
   */
  public readonly form: string | null;

  /**
   * Makes the offer.
   *
   * @param address The address the page asked for.
   * @param origin The origin of the referrer, or `null`.
   * @param form The id of the form the page sends to the address, or `null`; `null` when left out.
   * @example
   * ```ts
   * import { PopupOffer } from "@noldova/browser.window";
   *
   * const offer: PopupOffer = new PopupOffer("https://www.example.com/", "https://docs.example.com");
   * ```
   */
  public constructor(address: string, origin: string | null, form?: string | null);
}

/**
 * The states the pane can show.
 */
export declare class PaneStates {
  /**
   * Every pane state, each once.
   *
   * @example
   * ```ts
   * import { PaneStates } from "@noldova/browser.window";
   *
   * const count: number = PaneStates.all.length;
   * ```
   */
  public static readonly all: readonly PaneState[];

  /**
   * Tells whether a value, such as one a message carries, is a pane state.
   *
   * @param value The value to look up; it matches only exactly, case included.
   * @returns `true` when `value` is one of {@link PaneStates.all}, which narrows it to {@link PaneState}; `false` otherwise.
   * @example
   * ```ts
   * import { PaneStates } from "@noldova/browser.window";
   *
   * PaneStates.includes("Crashed");
   * PaneStates.includes("Closed");
   * ```
   */
  public static includes(value: string): value is PaneState;
}

/**
 * What the pane shows at one moment: its state, the page's address and title, where the history allows going, and any problem.
 * A value never changes; each event gives a new one.
 */
export declare class PaneStatus {
  /**
   * The status before the first navigation: `Empty`, with no address, title, history or problem.
   *
   * @example
   * ```ts
   * import { PaneState, PaneStatus } from "@noldova/browser.window";
   *
   * const isEmpty: boolean = PaneStatus.empty.state === PaneState.Empty;
   * ```
   */
  public static readonly empty: PaneStatus;

  /**
   * The status of a pane Noldova Desktop gave no view, or whose view the host closed: `Unavailable`, with no address, title, history or problem.
   *
   * @example
   * ```ts
   * import { PaneState, PaneStatus } from "@noldova/browser.window";
   *
   * const isUnavailable: boolean = PaneStatus.unavailable.state === PaneState.Unavailable;
   * ```
   */
  public static readonly unavailable: PaneStatus;

  /**
   * What the pane shows for its page.
   */
  public readonly state: PaneState;

  /**
   * The address to show, read-only: the page's address as the engine reports it, or after a failed load the address that failed; empty before the first navigation.
   */
  public readonly url: string;

  /**
   * The page's title, which is the page's own text and untrusted; empty when it has none.
   */
  public readonly title: string;

  /**
   * Whether going back is possible.
   */
  public readonly canGoBack: boolean;

  /**
   * Whether going forward is possible.
   */
  public readonly canGoForward: boolean;

  /**
   * Why the load failed, as the engine describes it, such as `ERR_NAME_NOT_RESOLVED`, while the state is `Failed`; `null` otherwise.
   */
  public readonly failureReason: string | null;

  /**
   * The origin of the address the check refused, as the URL standard writes it, or that address itself when its origin is opaque, which the
   * standard writes as `"null"`, such as `about:srcdoc`'s, while the state is `Refused`; `null` otherwise.
   */
  public readonly refusedOrigin: string | null;

  /**
   * What the page last asked for that the host refused, such as a download, until the next load starts or the person dismisses it; `null` otherwise.
   */
  public readonly refusedRequest: RefusedRequest | null;

  /**
   * The address a refused request was for, such as a new window's that didn't open, which the notice opens in the system's browser in place of the page's own, or the origin a pop-up was closed for; `null` otherwise.
   */
  public readonly refusedTarget: string | null;

  /**
   * Why the pane didn't go to an address the person typed, until a load starts, a load fails, the origin check refuses a navigation, the page asks for something the host refuses, or the person dismisses it; `null` otherwise.
   * At most one of it and {@link PaneStatus.refusedRequest} is set: the latest takes the other's place.
   */
  public readonly refusedAddress: AddressRefusal | null;

  /**
   * The latest new window the page asked for without a press of the person's, which the address bar's Pop-up blocked offers, until a load starts or the
   * person opens it; `null` otherwise.
   * It is apart from the tab's notice: a refused request or address leaves it, and it leaves them.
   */
  public readonly popup: PopupOffer | null;

  /**
   * Why the address may have been refused, while the state is `Refused`, as the pane was when the refusal came. An address with no username or
   * password and at most `AddressLimits.maximumUrlLength` characters long gives `Name` in a tab that opens any public site. In one that keeps
   * to its workspace's sites it gives `Name` too when Noldova Desktop says with the refusal, as `isUnreachable`, that the tab may open the site
   * and only its name was the reason, whether the refusal comes as an event or in the answer to a call. Without that, such a tab gives `Sites`
   * for the page's own navigation, such as a link the person clicked, which Desktop reports as an event, and for the first load of a page opened
   * from a tab a teammate acted in, and `Address` for a refusal in the answer to a call, such as navigate, back, forward or reload, since that
   * answer doesn't say why. Anything else gives `Address`.
   */
  public readonly refusalCause: RefusalCause;

  private constructor();

  /**
   * Gives the status after one of the page's events.
   *
   * @param event The event, as the pane reads it from Noldova Desktop's web view.
   * @param keepsToList Whether the pane's page opens only its workspace's sites, which a refusal's {@link PaneStatus.refusalCause} depends on; `true` by default.
   * @returns The new status; this same status when the event changes nothing shown.
   * A `State` event gives its address, title and history; while loading it gives `Loading` and clears a failure, a refusal or a crash, unless a refusal holds the load, and once loading stops
   * it turns `Loading` into `Loaded` and keeps any other state. Where loading stops with no address, or at `about:blank`, and no page to go back to, as after a stopped first load, it turns
   * `Loading` into `Empty` instead.
   * A `NavigationRefused` event refuses its origin, and when the pane isn't loading it holds the page's load: a loading `State` event at the page's address then keeps `Refused`
   * and the refused origin, so the load start and stop the view may still report show the refusal. The next `State` event ends the hold, and so does {@link PaneStatus.navigate}.
   * A refused request is kept in {@link PaneStatus.refusedRequest}, replacing the one before and any refused address, until a load starts or a load fails; a cleared profile changes nothing shown.
   * @example
   * ```ts
   * import { PaneStatus, ViewStateEvent } from "@noldova/browser.window";
   *
   * const loading: PaneStatus = PaneStatus.empty.apply(new ViewStateEvent("https://example.com/", "", true, false, false));
   * ```
   */
  public apply(event: ViewEvent, keepsToList?: boolean): PaneStatus;

  /**
   * Gives the status after the page's state: its address, title and history; while loading it gives `Loading` and clears a failure, a refusal or a crash,
   * unless a refusal holds the load at the page's address, and once loading stops it turns `Loading` into `Loaded` and keeps any other state.
   * Where loading stops with no address, or at `about:blank`, it turns `Loading` into `Empty` while there is no page to go back to, as after a stopped first load, and into `Loaded` otherwise.
   * A refused request, a refused address or a pop-up that came while `Loading` stays through the rest of that load; a load that starts after it clears it.
   *
   * @param state The page's state.
   * @returns The new status.
   * @example
   * ```ts
   * import { PaneStatus, ViewStateEvent } from "@noldova/browser.window";
   *
   * const loading: PaneStatus = PaneStatus.empty.show(new ViewStateEvent("https://example.com/", "", true, false, false));
   * ```
   */
  public show(state: ViewStateEvent): PaneStatus;

  /**
   * Gives the status at the end of a load that led to another address, while the pane goes on there: `Loaded` in place of `Empty`, so the pane isn't empty in between.
   *
   * @returns The new status; this same status when it isn't `Empty`.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const between: PaneStatus = PaneStatus.empty.passOn();
   * ```
   */
  public passOn(): PaneStatus;

  /**
   * Gives the status once nobody goes on to the address a load led to: `Empty` in place of `Loaded` where there is no address and no page to go back to.
   *
   * @returns The new status; this same status when it has a page, or another state.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const left: PaneStatus = PaneStatus.empty.passOn().settle();
   * ```
   */
  public settle(): PaneStatus;

  /**
   * Gives the status after a load failed: `Failed`, with the failed address and the failure's description, and no refusal or pop-up, except a refused
   * request, a refused address or a pop-up that came while that load was `Loading`.
   *
   * @param failure The failed load.
   * @returns The new status.
   * @example
   * ```ts
   * import { PaneStatus, ViewLoadFailureEvent } from "@noldova/browser.window";
   *
   * const failed: PaneStatus = PaneStatus.empty.fail(new ViewLoadFailureEvent("https://example.com/", -105, "ERR_NAME_NOT_RESOLVED"));
   * ```
   */
  public fail(failure: ViewLoadFailureEvent): PaneStatus;

  /**
   * Gives the status after the page's process ended: `Crashed`, with the page's address, title and history, and any refused request, refused address or pop-up kept.
   *
   * @returns The new status.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const crashed: PaneStatus = PaneStatus.empty.crash();
   * ```
   */
  public crash(): PaneStatus;

  /**
   * Gives the status after the origin check refused an address, such as in a navigation's answer, with the page's address, title and history kept.
   *
   * @param origin The refused address's origin, as the URL standard writes it.
   * @param holdsRefusedLoad Whether the refusal holds the page's load that the view may still report after it, at the page's address, so that load
   * shows the refusal until the view's next state; `false`, the default, for a refusal that answers a navigation, which has no load to hold.
   * @param address The refused address, which the status names in place of an opaque origin, `"null"`; `null`, the default, names the origin as given.
   * @param refusalCause Why the address may have been refused, as {@link PaneStatus.refusalCause} says; `Address` by default.
   * @returns The new status, with no refused address; this same status when it was already refused for that origin, had no refused address,
   * held the same load and was refused the same way.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const refused: PaneStatus = PaneStatus.empty.refuse("https://example.com");
   * const holding: PaneStatus = PaneStatus.empty.refuse("https://example.com", true);
   * const srcdoc: PaneStatus = PaneStatus.empty.refuse("null", true, "about:srcdoc");
   * ```
   */
  public refuse(origin: string, holdsRefusedLoad?: boolean, address?: string | null, refusalCause?: RefusalCause): PaneStatus;

  /**
   * Gives the status once the person or an agent started a navigation, which is new, so a refusal holds none of its loads, a refused request's notice goes, and so do
   * a blocked pop-up's offer and a refused address while the page loads.
   *
   * @returns The new status, which holds no load and has no refused request, nor, while the page loads, a pop-up or a refused address; this same status when it
   * held none of the four.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const navigating: PaneStatus = PaneStatus.empty.refuse("https://example.com", true).navigate();
   * ```
   */
  public navigate(): PaneStatus;

  /**
   * Gives the status after the pane didn't go to an address the person typed, with the page, its state and its history kept.
   *
   * @param reason Why the address was refused, by the pane itself or by the runtime part, or `Failed` when the runtime part's request failed.
   * @param origin The refused address's origin, when the runtime part refused its site; `null`, the default, for text that names no site.
   * Over a `Failed` or `Refused` state, an origin gives a `Refused` state of its own, which dismissing the address's notice takes back, so the
   * page never names two addresses.
   * @returns The new status, with this reason in place of any refused request, and any pop-up kept; this same status when it already had this reason, and this
   * origin.
   * @example
   * ```ts
   * import { TypedAddressRefusal } from "@noldova/browser.protocol";
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const refused: PaneStatus = PaneStatus.empty.refuseAddress(TypedAddressRefusal.NotAnAddress);
   * const local: PaneStatus = PaneStatus.empty.refuseAddress(TypedAddressRefusal.Local, "http://192.168.1.20");
   * ```
   */
  public refuseAddress(reason: AddressRefusal, origin?: string | null): PaneStatus;

  /**
   * Gives the status of a tab that came back with an address on this computer or its network, which opens once the person asks for it.
   *
   * @param url The address the tab came back with.
   * @param title The title the tab had there; empty by default.
   * @returns The status, `Refused` with the cause `Waiting`.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const waiting: PaneStatus = PaneStatus.empty.wait("http://192.168.1.20/");
   * ```
   */
  public wait(url: string, title?: string): PaneStatus;

  /**
   * Whether the tab came back with an address on this computer or its network and waits for the person to ask for it.
   */
  public get isWaiting(): boolean;

  /**
   * The refused address the pane shows in the page's place, or null while it shows none, waits for the person, or knows no address to name.
   * {@link PaneStatus.url} and {@link PaneStatus.title} stay those of the page before.
   */
  public get refusedName(): string | null;

  /**
   * Gives the status once the person dismissed or acted on the notice of a refused request, with everything else kept.
   *
   * @returns The new status, with no refused request; this same status when it had none.
   * @example
   * ```ts
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const quiet: PaneStatus = PaneStatus.empty.dismissRequest();
   * ```
   */
  public dismissRequest(): PaneStatus;

  /**
   * Gives the status once the page got a file or a folder: a refusal of one goes, and every other refusal stays.
   *
   * @returns The status after the change, or this one when no file or folder was refused.
   * @example
   * ```ts
   * import { PaneStatus, RefusedRequest } from "@noldova/browser.window";
   *
   * const refused: PaneStatus = PaneStatus.empty.refuseRequest(RefusedRequest.DroppedFolder);
   * const quiet: PaneStatus = refused.takeFiles();
   * ```
   */
  public takeFiles(): PaneStatus;

  /**
   * Gives the status once the person opened the pop-up the address bar offered, with everything else kept.
   *
   * @returns The new status, with no pop-up; this same status when it had none.
   * @example
   * ```ts
   * import { PaneStatus, PopupOffer } from "@noldova/browser.window";
   *
   * const quiet: PaneStatus = PaneStatus.empty.offerPopup(new PopupOffer("https://example.com/", null)).dismissPopup();
   * ```
   */
  public dismissPopup(): PaneStatus;

  /**
   * Gives the status once the person dismissed the notice of a refused address, or put the page's address back in the field, with everything else kept.
   *
   * @returns The new status, with no refused address, and the pop-up it had; this same status when it had none.
   * @example
   * ```ts
   * import { TypedAddressRefusal } from "@noldova/browser.protocol";
   * import { PaneStatus } from "@noldova/browser.window";
   *
   * const quiet: PaneStatus = PaneStatus.empty.refuseAddress(TypedAddressRefusal.NotWeb).dismissAddress();
   * ```
   */
  public dismissAddress(): PaneStatus;

  /**
   * Gives the status with a new window the page asked for that didn't open, in place of an earlier one, and with the tab's notice kept.
   *
   * @param popup The address the page asked for and the origin that asked.
   * @returns The new status; this same status when it already had this offer.
   * @example
   * ```ts
   * import { PaneStatus, PopupOffer } from "@noldova/browser.window";
   *
   * const offered: PaneStatus = PaneStatus.empty.offerPopup(new PopupOffer("https://example.com/", null));
   * ```
   */
  public offerPopup(popup: PopupOffer): PaneStatus;

  /**
   * Gives the status with the notice of a request of the page that got nothing, in place of a typed address's notice, and with any pop-up kept.
   *
   * @param request The request that got nothing.
   * @param target The address the request was for, such as the new window's; `null`, the default, for the page's own.
   * @returns The new status, or this one when its notice already names that request and address.
   * @example
   * ```ts
   * import { PaneStatus, RefusedRequest } from "@noldova/browser.window";
   *
   * const refused: PaneStatus = PaneStatus.empty.refuseRequest(RefusedRequest.NewWindow, "https://example.com/");
   * ```
   */
  public refuseRequest(request: RefusedRequest, target?: string | null): PaneStatus;
}

/**
 * The base of every exception Browser's window part throws, so an app can catch them as one kind.
 *
 * @example
 * ```ts
 * import { BrowserWindowException, PaneUnavailableException } from "@noldova/browser.window";
 *
 * console.log(new PaneUnavailableException() instanceof BrowserWindowException);
 * ```
 */
export declare abstract class BrowserWindowException extends Exception {
  /**
   * Makes the exception with its message, and the failure that caused it, if any.
   *
   * @param message What failed, from the window part's resources.
   * @param options The cause, as context's exception options carry it.
   */
  protected constructor(message: string, options?: ExceptionOptions);
}

/**
 * Thrown when a pane Noldova Desktop gave no view, or whose view the host closed, is asked to navigate, move through its history, reload or stop.
 */
export declare class PaneUnavailableException extends BrowserWindowException {
  /**
   * `PaneUnavailableException`.
   */
  public override readonly name: string;

  /**
   * Makes the exception, with a message that says the pane has no embedded view, or the host closed it.
   *
   * @example
   * ```ts
   * import { PaneUnavailableException } from "@noldova/browser.window";
   *
   * function isUnavailable(error: unknown): boolean {
   *   return error instanceof PaneUnavailableException;
   * }
   * ```
   */
  public constructor();
}

/**
 * Drives one pane's page through Noldova Desktop's window bridge: it follows the page's events and answers into a {@link PaneStatus} and moves through the history; the module's own elements, such as its menu, lie over the live page.
 */
export declare class PaneController {
  /**
   * Starts following a view's events.
   *
   * @param view The pane's page, which the controller owns from now on and closes in {@link PaneController.close};
   * `null` when Noldova Desktop has no view to give, and the pane stays {@link PaneStatus.unavailable}.
   * @param keepsToList Tells whether the pane's page opens only its workspace's sites at that moment, asked at each refusal; always, by default.
   * @param resume Hears that the person goes back, forward or reloads, before the page does, and gives what to wait for first, or null, the default.
   * @param keepsAsking Tells whether a reload that loads the address anew asks the person again for what the page may use, such as the camera, also when
   * they allowed its site before; never, by default.
   * @param isLocal Tells whether an address is on this computer or its network and opens there only for the person or for a page that leads to it, so a
   * reload after a crash brings it back as the one or the other; never, by default.
   * @example
   * ```ts
   * import { QualifiedName, WebViewPane } from "@noldova/desktop.protocol";
   * import type { IWindowWebViews } from "@noldova/desktop.window";
   * import { PaneController } from "@noldova/browser.window";
   *
   * async function openAsync(webViews: IWindowWebViews): Promise<PaneController> {
   *   return new PaneController(await webViews.openAsync(new WebViewPane(QualifiedName.parse("browser.page"), crypto.randomUUID()), "workspace-1"));
   * }
   * ```
   * @example
   * ```ts
   * import { PaneController } from "@noldova/browser.window";
   *
   * const unavailable: PaneController = new PaneController(null);
   * ```
   */
  public constructor(view: IWebViewHandle | null, keepsToList?: () => boolean, resume?: () => Promise<void> | null, keepsAsking?: () => boolean,
    isLocal?: (address: string) => boolean);

  /**
   * What the pane shows now; {@link PaneStatus.empty} until the first event, or {@link PaneStatus.unavailable} with no view or once the host closed it.
   */
  public get status(): PaneStatus;

  /**
   * Whether the tab shows, or waits at, an address on this computer or its network that a page led it to, not the person.
   */
  public get isLed(): boolean;

  /**
   * The view's zoom as a factor, 1 for 100%, which starts at 1 and follows the view's `Zoom` events and the zoom calls' answers.
   */
  public get zoom(): number;

  /**
   * The zoom the page has until the person zooms it, and again once they reset it, as a factor: 1 until {@link PaneController.useZoomAsync} or {@link PaneController.useZoomsAsync} gives another.
   */
  public get defaultZoom(): number;

  /**
   * The zoom the person gave the page, from the toolbar, the menu or the keys, or null while the page has the default one, and while the zooms of
   * sites are remembered, since the page's site then has it.
   */
  public get ownZoom(): number | null;

  /**
   * Whether {@link PaneController.resetZoomAsync} changes anything: true while the page isn't at the default zoom, and while its site has a zoom
   * of its own, also one that equals the default.
   */
  public get canResetZoom(): boolean;

  /**
   * The page's icon as a `data:image` URL, which starts as null for none and follows the view's `Favicon` events.
   */
  public get favicon(): string | null;

  /**
   * The address the person entered, from the start of its navigation until its page arrives or its load ends, and null otherwise. It reads a signal,
   * so a computed value that reads it follows it.
   */
  public get loadingAddress(): string | null;

  /**
   * Whether the pane goes on to the address its load led to, between the end of that load and the start of the next one. The status is `Loaded` then, at the address of the
   * page before, while for the person the pane still loads. It reads a signal, so a computed value that reads it follows it.
   */
  public get isGoingOn(): boolean;

  /**
   * Whether the page is a PDF that shows nothing, since an agent used the view when it loaded.
   */
  public get isPdfHidden(): boolean;

  /**
   * Whether the page's view shows in the place of a failed load, so Noldova Desktop can ask over it whether to send the page's form again.
   */
  public get asksForm(): boolean;

  /**
   * Listens to each change of {@link PaneController.status} and of {@link PaneController.asksForm}.
   *
   * @param listener Called with each new status, in order; it must not throw.
   * @returns A function that stops the listening; calling it again does nothing.
   * @example
   * ```ts
   * import type { PaneController, PaneStatus } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onChange((status: PaneStatus) => console.log(status.state));
   * }
   * ```
   */
  public onChange(listener: (status: PaneStatus) => void): () => void;

  /**
   * Tells the listener of each new window the page asks for, until it stops listening or the controller closes.
   *
   * @param listener Called with each request.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController, ViewNewWindowEvent } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onNewWindow((event: ViewNewWindowEvent) => console.log(event.address));
   * }
   * ```
   */
  public onNewWindow(listener: (event: ViewNewWindowEvent) => void): () => void;

  /**
   * Tells the listener of each of the pane's keys the person presses in the page, until it stops listening or the controller closes.
   *
   * @param listener Called with each key.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController, ViewKeyEvent } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onKey((event: ViewKeyEvent) => console.log(event.name));
   * }
   * ```
   */
  public onKey(listener: (event: ViewKeyEvent) => void): () => void;

  /**
   * Tells the listener each time the person asks for the page before or after, until it stops listening or the controller closes.
   *
   * @param listener Called with each press.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController, ViewHistoryEvent } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onHistory((event: ViewHistoryEvent) => console.log(event.action));
   * }
   * ```
   */
  public onHistory(listener: (event: ViewHistoryEvent) => void): () => void;

  /**
   * Tells the listener of each change of the view's zoom, by the zoom calls, the person's keys or the wheel, once each, without a change of status,
   * until it stops listening or the controller closes.
   *
   * @param listener Called with the new zoom as a factor, 1 for 100%.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onZoom((factor: number) => console.log(`${String(Math.round(factor * 100))}%`));
   * }
   * ```
   */
  public onZoom(listener: (factor: number) => void): () => void;

  /**
   * Tells the listener of each step the person zooms the page by, with the keys, the wheel or the browser's own controls, also one that changes nothing at
   * the smallest or greatest zoom. A site's own zoom, another tab's and a new one in Settings are no step.
   *
   * @param listener Called with the page's zoom after the step as a factor, 1 for 100%.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onPersonZoom((factor: number) => console.log(factor));
   * }
   * ```
   */
  public onPersonZoom(listener: (factor: number) => void): () => void;

  /**
   * Tells the listener that the person zoomed the site the page is of, or reset it, until it stops listening or the controller closes. A page
   * whose zooms have no `hosts` tells none, nor does one without a site.
   *
   * @param listener Called with the site's host name, and its zoom as a factor, or null for the default one.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onSiteZoom((host: string, zoom: number | null) => console.log(host, zoom));
   * }
   * ```
   */
  public onSiteZoom(listener: (host: string, zoom: number | null) => void): () => void;

  /**
   * Waits for the person's next click or Escape in the page, or for the page's next navigation, and tells the listener once which came,
   * so a list open over the page can close. A page has its clicks and keys to itself while it has the focus. Without a view, it tells nothing.
   *
   * @param listener Called once, with what ended the wait.
   * @returns The function that ends the wait without a call.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function closeWith(controller: PaneController, close: () => void): () => void {
   *   return controller.watchDismissal(() => close());
   * }
   * ```
   */
  public watchDismissal(listener: (reason: WebViewDismissal) => void): () => void;

  /**
   * Tells the listener each icon report from Desktop, including equal images across documents, without a change of status, until it stops listening or the controller closes.
   *
   * @param listener Called with the new icon as a `data:image` URL, or null for none.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onFavicon((image: string | null) => console.log(Object.isNull(image) ? "No icon" : "An icon"));
   * }
   * ```
   */
  public onFavicon(listener: (image: string | null) => void): () => void;

  /**
   * Asks the listener first about each redirect the origin check refused, until it stops listening or the controller closes; a listener
   * that takes the redirect on, such as one that follows a typed address's redirects, answers true, and the status then shows no refusal for it.
   *
   * @param listener Called with each refused redirect; it answers whether it took the redirect on.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onRefusedRedirect((event: ViewRefusalEvent) => event.origin === "https://www.example.com");
   * }
   * ```
   */
  public onRefusedRedirect(listener: (event: ViewRefusalEvent) => boolean): () => void;

  /**
   * Asks the listener first about each navigation that the person's own click on a link started and the origin check refused, until it
   * stops listening or the controller closes; a listener that takes it on, such as one that goes there as the person's typed address,
   * answers true, and the status then shows no refusal for it.
   *
   * @param listener Called with each refused navigation the person's click started; it answers whether it took the navigation on.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController): () => void {
   *   return controller.onRefusedPress((event: ViewRefusalEvent) => event.origin === "https://www.example.com");
   * }
   * ```
   */
  public onRefusedPress(listener: (event: ViewRefusalEvent) => boolean): () => void;

  /**
   * Listens for Noldova Desktop's `LinkPressed`: the person pressed a link in the page's main frame that starts an allowed load of another document in the pane
   * itself, told before that load starts. Not told are a link in a child frame, even one that opens in the whole tab, a link that stays on the page, such as a
   * jump to a part of it or one the page handles itself, a link to an address the pane refuses, which {@link PaneController.onRefusedPress} tells, a script's
   * load, a form's and an agent's press.
   *
   * @param listener Called at each press.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function follow(controller: PaneController, leave: () => void): () => void {
   *   return controller.onLinkPress(leave);
   * }
   * ```
   */
  public onLinkPress(listener: () => void): () => void;

  /**
   * Tells the controller that a navigation it didn't start, such as an agent's, began on the page, which is new too, so a refusal holds
   * none of its loads; listeners hear of a change. It does nothing once the controller closed or the tab is unavailable.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function followed(controller: PaneController): void {
   *   controller.followNavigation();
   * }
   * ```
   */
  public followNavigation(): void;

  /**
   * Shows the not-allowed page for an origin, such as a redirect's that the runtime part refused; listeners hear of the change.
   * It does nothing once the controller closed or the tab is unavailable.
   *
   * @param origin The refused origin, as the URL standard writes it.
   * @param address The refused address, which the page names in place of an opaque origin, `"null"`; `null`, the default, names the origin, and an
   * opaque one as "this page".
   * @param cause Why the address may have been refused, as {@link PaneStatus.refusalCause} says; `Address` by default.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function refuse(controller: PaneController): void {
   *   controller.refuseNavigation("https://www.example.com");
   * }
   * ```
   */
  public refuseNavigation(origin: string, address?: string | null, cause?: RefusalCause): void;

  /**
   * Offers a new window the page asked for, which didn't open, in the address bar's Pop-up blocked; listeners hear of the change.
   * It does nothing once the controller closed or the tab is unavailable.
   *
   * @param address The address the page asked for.
   * @param origin The origin that asked, or `null`.
   * @param form The id of the form the page sends to the address, or `null`; `null` when left out.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function offer(controller: PaneController): void {
   *   controller.offerPopup("https://example.com/", null);
   * }
   * ```
   */
  public offerPopup(address: string, origin: string | null, form?: string | null): void;

  /**
   * Says in the tab's notice that a request of the page got nothing, such as a new window Noldova Desktop didn't open as a page.
   * It does nothing once the controller closed or the tab is unavailable.
   *
   * @param request The request that got nothing.
   * @param target The address the request was for, such as the new window's; `null`, the default, for the page's own.
   * @example
   * ```ts
   * import { type PaneController, RefusedRequest } from "@noldova/browser.window";
   *
   * function refuse(controller: PaneController): void {
   *   controller.refuseRequest(RefusedRequest.NewWindow, "https://example.com/");
   * }
   * ```
   */
  public refuseRequest(request: RefusedRequest, target?: string | null): void;

  /**
   * Loads an address, after Noldova Desktop's origin check; a refusal also turns the status `Refused`.
   *
   * @param url The address to load.
   * @param isAsked Whether the person asked for this address, as by typing it: a file it leads to is then saved without asking again. False by default.
   * @param opensLocal Whether the person asked themselves for an address on this computer or its network, which an app that is a browser opens
   * for this load alone. False by default.
   * @param keepsAsking Whether the page asks the person again for what it may use, such as the camera, also when they allowed its site before. False by default.
   * @param enteredAddress The address the person entered that leads to this one, most often the same, which {@link PaneController.loadingAddress} says while it loads.
   * Null, the default, when a page or a link leads there.
   * @param lead The page that chose the address, or `null`, the default, when the person did.
   * @returns A promise of Noldova Desktop's answer, `Started` or `Refused` with the origin, which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import { WebViewNavigationKind } from "@noldova/desktop.protocol";
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function openAsync(controller: PaneController): Promise<boolean> {
   *   return (await controller.navigateAsync("https://example.com/")).kind === WebViewNavigationKind.Started;
   * }
   * ```
   */
  public navigateAsync(url: string, isAsked?: boolean, opensLocal?: boolean, keepsAsking?: boolean, enteredAddress?: string | null,
    lead?: PageLead | null): Promise<WebViewNavigation>;

  /**
   * Stops an address the person asked for that Noldova Desktop hasn't answered yet, as they enter something else, so its late answer loads nothing and
   * changes nothing. It does so with Noldova Desktop's Stop, so a page that still loads then stops too; without such an address nothing stops.
   *
   * @returns Whether there was such an address.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function enterNext(controller: PaneController): string {
   *   return controller.dropUnanswered() ? "stopped" : "nothing waited";
   * }
   * ```
   */
  public dropUnanswered(): boolean;

  /**
   * Loads the first page of a tab that is a copy of another: the page of the copied history, or the address when there is no history.
   *
   * @param url The address the first tab shows.
   * @param opensLocal Whether the person asked for this very address, which may then be on this computer or its network.
   * @param keepsAsking Whether an earlier answer to what a page may use doesn't count here.
   * @param lead What led the first tab there when a page chose the address; null, the default, for the person's own choice.
   * @returns A promise of Noldova Desktop's answer, `Started` or `Refused` with the origin, which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function copyAsync(controller: PaneController): Promise<void> {
   *   await controller.openCopyAsync("https://example.com/", false, false);
   * }
   * ```
   */
  public openCopyAsync(url: string, opensLocal: boolean, keepsAsking: boolean, lead?: PageLead | null): Promise<WebViewNavigation>;

  /**
   * Shows that the tab came back with an address on this computer or its network, which its Reload then opens; nothing loads until then.
   *
   * @param url The address the tab came back with.
   * @param title The title the tab had there; empty by default.
   * @param isLed Whether a page led the tab there, so its Reload opens the address as a page's choice again; false by default.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function restore(controller: PaneController): void {
   *   controller.waitForPerson("http://192.168.1.20/");
   * }
   * ```
   */
  public waitForPerson(url: string, title?: string, isLed?: boolean): void;

  /**
   * Tells that the view may come back with the pages the tab had before the app closed, the one at the address on show. The first navigation then brings them back, behind its page when it goes to another address.
   *
   * @param url The address the tab came back with.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function restore(controller: PaneController): void {
   *   controller.bringBack("https://example.com/");
   * }
   * ```
   */
  public bringBack(url: string): void;

  /**
   * Goes back one history entry, for the pane's back control; a refusal also turns the status `Refused`.
   *
   * @returns A promise of Noldova Desktop's answer, `Started`, `Refused` with the origin, or `NoHistory`, which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function backAsync(controller: PaneController): Promise<void> {
   *   if (controller.status.canGoBack)
   *     await controller.goBackAsync();
   * }
   * ```
   */
  public goBackAsync(): Promise<WebViewNavigation>;

  /**
   * Goes forward one history entry, for the pane's forward control; a refusal also turns the status `Refused`.
   *
   * @returns A promise of Noldova Desktop's answer, `Started`, `Refused` with the origin, or `NoHistory`, which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function forwardAsync(controller: PaneController): Promise<void> {
   *   if (controller.status.canGoForward)
   *     await controller.goForwardAsync();
   * }
   * ```
   */
  public goForwardAsync(): Promise<WebViewNavigation>;

  /**
   * Reloads the page, for the pane's reload control, which also restarts a crashed page; a refusal also turns the status `Refused`.
   * A failed load that sent a form turns {@link PaneController.asksForm} on instead, since only the person may send the form again.
   *
   * @returns A promise of Noldova Desktop's answer, `Started` or `Refused` with the origin, which rejects when the view is closed or the pane has no view.
   * It is `NoHistory` when a tab that waited for this reload got a newer address or reload before it opened, so this one started nothing.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function reloadAsync(controller: PaneController): Promise<void> {
   *   await controller.reloadAsync();
   * }
   * ```
   */
  public reloadAsync(): Promise<WebViewNavigation>;

  /**
   * Asks the person whether to send the failed page's form again, once the page's view shows; it does nothing while no question is due.
   *
   * @returns A promise that resolves once Noldova Desktop has the question, or once nothing was to ask.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function askAsync(controller: PaneController): Promise<void> {
   *   if (controller.asksForm)
   *     await controller.askFormAsync();
   * }
   * ```
   */
  public askFormAsync(): Promise<void>;

  /**
   * Ends the question whether to send the page's form again, as after the person's Cancel, so the failed load's state shows again.
   * Does nothing before the question was asked.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function leave(controller: PaneController): void {
   *   controller.endFormQuestion();
   * }
   * ```
   */
  public endFormQuestion(): void;

  /**
   * Stops the page's load, for the pane's stop control.
   *
   * @returns A promise of Noldova Desktop's answer, `Started`, which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import { type PaneController, PaneState } from "@noldova/browser.window";
   *
   * async function stopAsync(controller: PaneController): Promise<void> {
   *   if (controller.status.state === PaneState.Loading)
   *     await controller.stopAsync();
   * }
   * ```
   */
  public stopAsync(): Promise<WebViewNavigation>;

  /**
   * Ends the wait for the page of an entered address whose site led to another one, once nobody goes on there, so {@link PaneController.loadingAddress}
   * is null again, and a pane that has no page is `Empty` again. Without such a wait nothing changes.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function giveUp(controller: PaneController): string {
   *   controller.leaveRedirect();
   *   return controller.loadingAddress ?? controller.status.url;
   * }
   * ```
   */
  public leaveRedirect(): void;

  /**
   * Steps the view's zoom in to Noldova Desktop's next step, as the person's Ctrl+= does; zoom listeners hear of the change.
   *
   * @returns A promise of the zoom the view took, as a factor, which stays at 5 at the greatest step, and which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function zoomInAsync(controller: PaneController): Promise<number> {
   *   return controller.zoomInAsync();
   * }
   * ```
   */
  public zoomInAsync(): Promise<number>;

  /**
   * Steps the view's zoom out to Noldova Desktop's previous step, as the person's Ctrl+- does; zoom listeners hear of the change.
   *
   * @returns A promise of the zoom the view took, as a factor, which stays at 0.25 at the least step, and which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function zoomOutAsync(controller: PaneController): Promise<number> {
   *   return controller.zoomOutAsync();
   * }
   * ```
   */
  public zoomOutAsync(): Promise<number>;

  /**
   * Sets the view's zoom back to {@link PaneController.defaultZoom}, as the person's Ctrl+0 does; zoom listeners hear of the change.
   *
   * @returns A promise of the zoom the view took, which rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function resetZoomAsync(controller: PaneController): Promise<void> {
   *   if (controller.zoom !== controller.defaultZoom)
   *     await controller.resetZoomAsync();
   * }
   * ```
   */
  public resetZoomAsync(): Promise<number>;

  /**
   * Opens the developer tools of the view's page in a window of their own, or closes them when they are open, as the person's F12 does. Only the person
   * opens them: no tool of an agent calls this.
   *
   * @returns A promise that settles once the tools opened or closed, which rejects when the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function toggleTools(controller: PaneController): Promise<void> {
   *   return controller.toggleDeveloperToolsAsync();
   * }
   * ```
   */
  public toggleDeveloperToolsAsync(): Promise<void>;

  /**
   * Gives a page that comes back the zoom the person gave it before, which it keeps as if they had zoomed it now.
   *
   * @param factor The zoom {@link PaneController.ownZoom} had, where 1 is the page's own size.
   * @returns A promise that ends once the view took the zoom, and rejects when the view is closed or the pane has no view.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function passZoomAsync(before: PaneController, after: PaneController): Promise<void> {
   *   if (before.ownZoom !== null)
   *     await after.restoreZoomAsync(before.ownZoom);
   * }
   * ```
   */
  public restoreZoomAsync(factor: number): Promise<void>;

  /**
   * Takes another default zoom, and zooms the page to it unless the person zoomed the page or its site has a zoom of its own.
   *
   * @remarks
   * The zooms of sites that {@link PaneController.useZoomsAsync} gave stay.
   *
   * @param factor The zoom as a factor, 1 for 100%.
   * @returns A promise that settles once the page has the zoom, at once for a page that keeps its own, without a view, or closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function startLargerAsync(controller: PaneController): Promise<void> {
   *   await controller.useZoomAsync(1.25);
   * }
   * ```
   */
  public useZoomAsync(factor: number): Promise<void>;

  /**
   * Takes other zooms: the default one, and with `hosts` that of each site that has its own.
   *
   * @remarks
   * With `hosts`, the page takes its site's zoom, or the default one, and so does each later page of another site from its first frame.
   * Without them, the page takes the default zoom unless the person zoomed it.
   *
   * @param zooms The zooms, as Noldova Desktop's `WebViewZooms`.
   * @returns A promise that settles once the page has the zoom, at once for a page that keeps its own, without a view, or closed.
   * @example
   * ```ts
   * import { WebViewZooms } from "@noldova/desktop.protocol";
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function startLargerAsync(controller: PaneController): Promise<void> {
   *   await controller.useZoomsAsync(new WebViewZooms(1.25, new Map([["docs.example.com", 1.5]])));
   * }
   * ```
   */
  public useZoomsAsync(zooms: WebViewZooms): Promise<void>;

  /**
   * Searches the view's page for the text, ending any running search, and marks the first match, as the find bar does as the person types.
   *
   * @param text The text to find; an empty text only ends the running search.
   * @returns A promise of the number of matches and the 1-based active one, 0 when none, or of a search the engine timed out or that a navigation, a crash or a newer
   * search ended, with no matches.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function countAsync(controller: PaneController, text: string): Promise<number> {
   *   return (await controller.findAsync(text)).matches;
   * }
   * ```
   */
  public findAsync(text: string): Promise<IWebViewFound>;

  /**
   * Moves the running search to its next match, wrapping at the end, as Enter in the find bar does.
   *
   * @returns A promise of the number of matches and the 1-based active one; without a running search, of no matches.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function nextAsync(controller: PaneController): Promise<number> {
   *   return (await controller.findNextAsync()).active;
   * }
   * ```
   */
  public findNextAsync(): Promise<IWebViewFound>;

  /**
   * Moves the running search to its previous match, wrapping at the start, as Shift+Enter in the find bar does.
   *
   * @returns A promise of the number of matches and the 1-based active one; without a running search, of no matches.
   * @throws {@link PaneUnavailableException} As the rejection, when the pane has no view, the host closed its view, or the controller closed.
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * async function previousAsync(controller: PaneController): Promise<number> {
   *   return (await controller.findPreviousAsync()).active;
   * }
   * ```
   */
  public findPreviousAsync(): Promise<IWebViewFound>;

  /**
   * Ends the running search and clears its highlights, as closing the find bar does; nothing happens without a view, or once the controller closed.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function closeFind(controller: PaneController): void {
   *   controller.endFind();
   * }
   * ```
   */
  public endFind(): void;

  /**
   * Drops the status's refused request, once the person dismissed its notice; listeners hear of the change.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function dismiss(controller: PaneController): void {
   *   controller.dismissRequest();
   * }
   * ```
   */
  public dismissRequest(): void;

  /**
   * Sets the status's refused address, when the pane didn't go to an address the person typed; listeners hear of the change.
   * It does nothing once the controller is closed or the pane is unavailable.
   *
   * @param reason Why the address was refused.
   * @param origin The refused address's origin, when the runtime part refused its site; `null`, the default, for text that names no site,
   * as {@link PaneStatus.refuseAddress} takes it.
   * @example
   * ```ts
   * import { TypedAddressRefusal } from "@noldova/browser.protocol";
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function refuse(controller: PaneController): void {
   *   controller.refuseAddress(TypedAddressRefusal.NotAnAddress);
   *   controller.refuseAddress(TypedAddressRefusal.Local, "http://192.168.1.20");
   * }
   * ```
   */
  public refuseAddress(reason: AddressRefusal, origin?: string | null): void;

  /**
   * Drops the status's refused address, once the person dismissed its notice or put the page's address back; listeners hear of the change.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function dismiss(controller: PaneController): void {
   *   controller.dismissAddress();
   * }
   * ```
   */
  public dismissAddress(): void;

  /**
   * Drops the status's pop-up, once the person opened it from the address bar; listeners hear of the change.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function opened(controller: PaneController): void {
   *   controller.dismissPopup();
   * }
   * ```
   */
  public dismissPopup(): void;

  /**
   * Stops following the page, drops every listener and closes the view, if any, which ends its pending calls; later calls do nothing.
   *
   * @example
   * ```ts
   * import type { PaneController } from "@noldova/browser.window";
   *
   * function close(controller: PaneController): void {
   *   controller.close();
   * }
   * ```
   */
  public close(): void;
}

/**
 * One pane's hearing of its page's events: the listeners of the events that aren't its status, the view's zoom, and the origin the check
 * last refused, whose failed load the pane doesn't show; it changes the status through the function its {@link PaneController} gives.
 */
export declare class PaneHearing {
  /**
   * Starts a hearing with no listeners and a zoom of 1.
   *
   * @param changeStatus Called with each event that changes the pane's status.
   * @example
   * ```ts
   * import { PaneHearing, PaneStatus, type ViewEvent } from "@noldova/browser.window";
   *
   * let status: PaneStatus = PaneStatus.empty;
   * const hearing: PaneHearing = new PaneHearing((event: ViewEvent) => {
   *   status = status.apply(event);
   * });
   * ```
   */
  public constructor(changeStatus: (event: ViewEvent) => void);

  /**
   * The view's zoom as a factor, 1 for 100%, which follows {@link PaneHearing.zoomTo}.
   */
  public get zoom(): number;

  /**
   * The page's icon as a `data:image` URL, null for none, which follows {@link PaneHearing.showFavicon}.
   */
  public get favicon(): string | null;

  /**
   * Whether the page is a PDF that shows nothing, since an agent used the view when it loaded.
   */
  public get isPdfHidden(): boolean;

  /**
   * Tells the listener of each new window the page asks for, until it stops listening or the hearing is cleared.
   *
   * @param listener Called with each event.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing, ViewNewWindowEvent } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onNewWindow((event: ViewNewWindowEvent) => console.log(event.address));
   * }
   * ```
   */
  public onNewWindow(listener: (event: ViewNewWindowEvent) => void): () => void;

  /**
   * Tells the listener of each of the pane's keys the person presses in the page, until it stops listening or the hearing is cleared.
   *
   * @param listener Called with each event.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing, ViewKeyEvent } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onKey((event: ViewKeyEvent) => console.log(event.name));
   * }
   * ```
   */
  public onKey(listener: (event: ViewKeyEvent) => void): () => void;

  /**
   * Tells the listener each time the person asks for the page before or after, until it stops listening or the hearing is cleared.
   *
   * @param listener Called with each press.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing, ViewHistoryEvent } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onHistory((event: ViewHistoryEvent) => console.log(event.action));
   * }
   * ```
   */
  public onHistory(listener: (event: ViewHistoryEvent) => void): () => void;

  /**
   * Tells the listener of each change of the view's zoom, once each, until it stops listening or the hearing is cleared.
   *
   * @param listener Called with each factor, and whether it came with a page of another site.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onZoom((factor: number) => console.log(factor));
   * }
   * ```
   */
  public onZoom(listener: (factor: number, isBySite: boolean) => void): () => void;

  /**
   * Tells the listener of each step of the person's that changed nothing, as the page is at its smallest or greatest zoom, until it stops listening or the
   * hearing is cleared.
   *
   * @param listener Called with the zoom the page keeps.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onZoomLimit((factor: number) => console.log(factor));
   * }
   * ```
   */
  public onZoomLimit(listener: (factor: number) => void): () => void;

  /**
   * Tells the listener each icon report from Desktop, including equal images across documents, until it stops listening or the hearing is cleared.
   *
   * @param listener Called with each icon, or null for none.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onFavicon((image: string | null) => console.log(image));
   * }
   * ```
   */
  public onFavicon(listener: (image: string | null) => void): () => void;

  /**
   * Asks the listener first about each redirect the origin check refused, until it stops listening or the hearing is cleared; one that takes the redirect on answers true.
   *
   * @param listener Called with each event.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onRefusedRedirect((event: ViewRefusalEvent) => event.origin === "https://www.example.com");
   * }
   * ```
   */
  public onRefusedRedirect(listener: (event: ViewRefusalEvent) => boolean): () => void;

  /**
   * Asks the listener first about each refused navigation that the person's own click on a link started, until it stops listening or the hearing is cleared; one that takes it on answers true.
   *
   * @param listener Called with each event.
   * @returns The function that stops it listening.
   * @example
   * ```ts
   * import type { PaneHearing, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * function follow(hearing: PaneHearing): () => void {
   *   return hearing.onRefusedPress((event: ViewRefusalEvent) => event.origin === "https://www.example.com");
   * }
   * ```
   */
  public onRefusedPress(listener: (event: ViewRefusalEvent) => boolean): () => void;

  /**
   * Changes the pane's status by the event.
   *
   * @param event The event, which the status applies.
   * @example
   * ```ts
   * import { PaneHearing, ViewCrashEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.change(new ViewCrashEvent());
   * ```
   */
  public change(event: ViewEvent): void;

  /**
   * Tells each new-window listener of the request.
   *
   * @param event The page's request.
   * @example
   * ```ts
   * import { PaneHearing, ViewNewWindowEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.openWindow(new ViewNewWindowEvent("https://www.example.com/", true, "https://docs.example.com"));
   * ```
   */
  public openWindow(event: ViewNewWindowEvent): void;

  /**
   * Tells each key listener of the key.
   *
   * @param event The key.
   * @example
   * ```ts
   * import { PaneHearing, ViewKeyEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.pressKey(new ViewKeyEvent("reload"));
   * ```
   */
  public pressKey(event: ViewKeyEvent): void;

  /**
   * Tells each history listener that the person asked for the page before or after.
   *
   * @param event The press.
   * @example
   * ```ts
   * import { PaneHearing, ViewHistoryEvent } from "@noldova/browser.window";
   * import { WebViewAction } from "@noldova/desktop.protocol";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.moveInHistory(new ViewHistoryEvent(WebViewAction.Back));
   * ```
   */
  public moveInHistory(event: ViewHistoryEvent): void;

  /**
   * Keeps the view's new zoom and tells each zoom listener of it, once: a zoom equal to the one kept tells none.
   *
   * @param factor The new zoom, 1 for 100%.
   * @param isBySite Whether the zoom came with a page of another site, which the listeners hear too; false by default.
   * @returns The factor.
   * @example
   * ```ts
   * import { PaneHearing } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * const zoom: number = hearing.zoomTo(1.25);
   * ```
   */
  public zoomTo(factor: number, isBySite?: boolean): number;

  /**
   * Hears the zoom the view tells of: a new one as {@link PaneHearing.zoomTo} does, and the one it has already, unless it came with a page, as a step of the
   * person's at the smallest or greatest zoom.
   *
   * @param factor The zoom, 1 for 100%.
   * @param isBySite Whether the zoom came with a page of another site.
   * @example
   * ```ts
   * import { PaneHearing } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.hearZoom(1.25, false);
   * ```
   */
  public hearZoom(factor: number, isBySite: boolean): void;

  /**
   * Forwards each report, including null for no icon and equal images from successive documents.
   *
   * @param image The new icon as a `data:image` URL, or null for none.
   * @example
   * ```ts
   * import { PaneHearing } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.showFavicon("data:image/png;base64,iVBORw0KGgo=");
   * ```
   */
  public showFavicon(image: string | null): void;

  /**
   * Keeps the refused origin, whose failed load the pane then doesn't show, and changes the status by the refusal, unless it is a redirect
   * that a redirect listener takes on, or a navigation the person's click started that a press listener takes on.
   *
   * @param event The refusal.
   * @example
   * ```ts
   * import { PaneHearing, ViewRefusalEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.refuse(new ViewRefusalEvent("https://www.example.com/", "https://www.example.com", false));
   * ```
   */
  public refuse(event: ViewRefusalEvent): void;

  /**
   * Changes the status by the failed load, unless it is the load of the origin the check last refused, which the refusal shows: that one
   * ends the refusal's hold on failed loads.
   *
   * @param event The failed load.
   * @example
   * ```ts
   * import { PaneHearing, ViewLoadFailureEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.fail(new ViewLoadFailureEvent("https://www.example.com/", -105, "ERR_NAME_NOT_RESOLVED"));
   * ```
   */
  public fail(event: ViewLoadFailureEvent): void;

  /**
   * Changes the status by the page's state; once loading stops, a later failed load shows again.
   *
   * @param event The page's state.
   * @example
   * ```ts
   * import { PaneHearing, ViewStateEvent } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.show(new ViewStateEvent("https://www.example.com/", "Example", false, true, false));
   * ```
   */
  public show(event: ViewStateEvent): void;

  /**
   * Stops every listener listening, as the controller does when it closes.
   *
   * @example
   * ```ts
   * import { PaneHearing } from "@noldova/browser.window";
   *
   * const hearing: PaneHearing = new PaneHearing(() => undefined);
   * hearing.clear();
   * ```
   */
  public clear(): void;
}

/**
 * Keeps the pane's view in its placeholder: it mounts the view there once, as the view opens, since its page loads only once it is mounted, where the view fills the placeholder as the page lays it out, and shows it while its page is placed.
 */
export declare class PlaceholderTracker {
  /**
   * Mounts the view in the placeholder, hidden, so its page loads; a closed view does nothing.
   *
   * @param element The positioned element that marks where the page shows, such as one with `position: relative`.
   * @param view The pane's page.
   * @example
   * ```ts
   * import type { IWebViewHandle } from "@noldova/desktop.window";
   * import { PlaceholderTracker } from "@noldova/browser.window";
   *
   * function track(element: HTMLElement, view: IWebViewHandle): PlaceholderTracker {
   *   return new PlaceholderTracker(element, view);
   * }
   * ```
   */
  public constructor(element: HTMLElement, view: IWebViewHandle);

  /**
   * Shows the view while its page is placed, and hides it otherwise; once disposed it does nothing, and so does a closed view.
   *
   * @param isShown Whether the page is placed.
   * @example
   * ```ts
   * import type { PlaceholderTracker } from "@noldova/browser.window";
   *
   * function placed(tracker: PlaceholderTracker): void {
   *   tracker.place(true);
   * }
   * ```
   */
  public place(isShown: boolean): void;

  /**
   * Hides the view; later calls do nothing, and so does a closed view.
   *
   * @example
   * ```ts
   * import type { PlaceholderTracker } from "@noldova/browser.window";
   *
   * function stop(tracker: PlaceholderTracker): void {
   *   tracker.dispose();
   * }
   * ```
   */
  public dispose(): void;
}

/**
 * The browser module's window part, which Noldova Desktop activates in each window: it keeps the window's web views while it is active, for the
 * panes that open their tabs' views, and continues when the runtime starts again, since the main process holds the views.
 *
 * @example
 * ```ts
 * import { windowPart } from "@noldova/browser.window";
 *
 * console.log(windowPart.moduleId);
 * ```
 */
export declare const windowPart: IWindowPart;
