/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewAction } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { RefusedRequest } from "../../../src/app/enums/refused-request.ts";
import type { ViewEvent } from "../../../src/app/models/view-event.ts";
import { ViewHistoryEvent } from "../../../src/app/models/view-history-event.ts";
import { ViewKeyEvent } from "../../../src/app/models/view-key-event.ts";
import { ViewLoadFailureEvent } from "../../../src/app/models/view-load-failure-event.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../../../src/app/models/view-refusal-event.ts";
import { ViewRequestRefusalEvent } from "../../../src/app/models/view-request-refusal-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { PaneHearing } from "../../../src/app/services/pane-hearing.ts";

describe("PaneHearing", () => {
  const REFUSED: ViewRefusalEvent = new ViewRefusalEvent("https://refused.example/", "https://refused.example", false);
  const REFUSED_REDIRECT: ViewRefusalEvent = new ViewRefusalEvent("https://refused.example/", "https://refused.example", true);
  const REFUSED_PRESS: ViewRefusalEvent = new ViewRefusalEvent("https://refused.example/", "https://refused.example", false, true);
  const FAILED_REFUSED: ViewLoadFailureEvent = new ViewLoadFailureEvent("https://refused.example/a", -3, "ERR_ABORTED");
  const FAILED_OTHER: ViewLoadFailureEvent = new ViewLoadFailureEvent("https://other.example/", -105, "ERR_NAME_NOT_RESOLVED");

  let changes: ViewEvent[];
  let hearing: PaneHearing;

  beforeEach(() => {
    changes = [];
    hearing = new PaneHearing(t => changes.push(t));
  });

  it("changes the status by each event it is given to change", () => {
    const event: ViewRequestRefusalEvent = new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example");

    hearing.change(event);

    expect(changes).toStrictEqual([event]);
  });

  it("tells each new-window, key and history listener of its event, in order, until it stops listening, without a change of status", () => {
    const heard: string[] = [];
    const stopWindows: () => void = hearing.onNewWindow(t => heard.push(`window ${t.address}`));
    hearing.onNewWindow(t => heard.push(`second ${t.address}`));
    const stopKeys: () => void = hearing.onKey(t => heard.push(`key ${t.name}`));
    const stopHistory: () => void = hearing.onHistory(t => heard.push(`history ${t.action}`));

    hearing.openWindow(new ViewNewWindowEvent("https://two.example/", true, null));
    hearing.pressKey(new ViewKeyEvent("reload"));
    hearing.moveInHistory(new ViewHistoryEvent(WebViewAction.Back));
    stopWindows();
    stopKeys();
    stopHistory();
    hearing.openWindow(new ViewNewWindowEvent("https://three.example/", true, null));
    hearing.pressKey(new ViewKeyEvent("newPage"));
    hearing.moveInHistory(new ViewHistoryEvent(WebViewAction.Forward));

    expect([heard, changes]).toStrictEqual([["window https://two.example/", "second https://two.example/", "key reload", "history Back", "second https://three.example/"], []]);
  });

  it("keeps the view's zoom from 1 and tells the zoom listeners of each change once, until they stop listening", () => {
    const factors: number[] = [];
    const stop: () => void = hearing.onZoom(t => factors.push(t));

    const answers: number[] = [hearing.zoomTo(1), hearing.zoomTo(1.25), hearing.zoomTo(1.25)];
    stop();
    hearing.zoomTo(0.5);

    expect([answers, factors, hearing.zoom]).toStrictEqual([[1, 1.25, 1.25], [1.25], 0.5]);
  });

  it("tells the limit listeners alone of a zoom the page has already, until they stop listening, but not of one its site brings", () => {
    const [zooms, limits]: [number[], number[]] = [[], []];
    hearing.onZoom(t => zooms.push(t));
    const stop: () => void = hearing.onZoomLimit(t => limits.push(t));

    hearing.hearZoom(5, false);
    hearing.hearZoom(5, false);
    hearing.hearZoom(5, true);
    stop();
    hearing.hearZoom(5, false);

    expect([zooms, limits, hearing.zoom]).toStrictEqual([[5], [5], 5]);
  });

  it("asks the redirect listeners first about a refused redirect, and changes the status only when none takes it on", () => {
    const asked: ViewRefusalEvent[] = [];
    let takesOn: boolean = true;
    hearing.onRefusedRedirect(t => {
      asked.push(t);
      return takesOn;
    });

    hearing.refuse(REFUSED_REDIRECT);
    takesOn = false;
    hearing.refuse(REFUSED_REDIRECT);
    hearing.refuse(REFUSED);

    expect([asked, changes]).toStrictEqual([[REFUSED_REDIRECT, REFUSED_REDIRECT], [REFUSED_REDIRECT, REFUSED]]);
  });

  it("asks the press listeners first about a refused navigation the person's click started, never about one it didn't, and changes the status only when none takes it on", () => {
    const asked: ViewRefusalEvent[] = [];
    let takesOn: boolean = true;
    hearing.onRefusedPress(t => {
      asked.push(t);
      return takesOn;
    });

    hearing.refuse(REFUSED_PRESS);
    hearing.refuse(REFUSED);
    hearing.refuse(REFUSED_REDIRECT);
    takesOn = false;
    hearing.refuse(REFUSED_PRESS);

    expect([asked, changes]).toStrictEqual([[REFUSED_PRESS, REFUSED_PRESS], [REFUSED, REFUSED_REDIRECT, REFUSED_PRESS]]);
  });

  it("doesn't show the failed load of the origin it last heard refused, once, and shows any other failed load", () => {
    const unreadable: ViewLoadFailureEvent = new ViewLoadFailureEvent("not an address", -300, "ERR_INVALID_URL");

    hearing.fail(FAILED_REFUSED);
    hearing.refuse(REFUSED);
    hearing.fail(FAILED_OTHER);
    hearing.fail(unreadable);
    hearing.fail(FAILED_REFUSED);
    hearing.fail(FAILED_REFUSED);

    expect(changes).toStrictEqual([FAILED_REFUSED, REFUSED, FAILED_OTHER, unreadable, FAILED_REFUSED]);
  });

  it("changes the status by each state, and ends the refusal's hold on its failed load once a state stops loading, not while one loads", () => {
    const loading: ViewStateEvent = new ViewStateEvent("https://one.example/", "", true, false, false);
    const loaded: ViewStateEvent = new ViewStateEvent("https://one.example/", "One", false, false, false);

    hearing.refuse(REFUSED);
    hearing.show(loading);
    hearing.fail(FAILED_REFUSED);
    hearing.refuse(REFUSED);
    hearing.show(loaded);
    hearing.fail(FAILED_REFUSED);

    expect(changes).toStrictEqual([REFUSED, loading, REFUSED, loaded, FAILED_REFUSED]);
  });

  it("passes on every document's icon report, including an initial null and equal images, until listeners stop", () => {
    const icon: string = "data:image/png;base64,iVBORw0KGgo=";
    const images: (string | null)[] = [];
    const stop: () => void = hearing.onFavicon(t => images.push(t));
    const first: string | null = hearing.favicon;

    for (const image of [null, icon, icon, null])
      hearing.showFavicon(image);
    stop();
    hearing.showFavicon(icon);

    expect([first, images, hearing.favicon]).toStrictEqual([null, [null, icon, icon, null], icon]);
  });

  it("stops every listener at clear", () => {
    const heard: string[] = [];
    hearing.onNewWindow(() => heard.push("window"));
    hearing.onKey(() => heard.push("key"));
    hearing.onHistory(() => heard.push("history"));
    hearing.onZoom(() => heard.push("zoom"));
    hearing.onZoomLimit(() => heard.push("limit"));
    hearing.onFavicon(() => heard.push("favicon"));
    hearing.onRefusedRedirect(() => {
      heard.push("redirect");
      return true;
    });
    hearing.onRefusedPress(() => {
      heard.push("press");
      return true;
    });

    hearing.clear();
    hearing.openWindow(new ViewNewWindowEvent("https://two.example/", true, null));
    hearing.pressKey(new ViewKeyEvent("reload"));
    hearing.moveInHistory(new ViewHistoryEvent(WebViewAction.Back));
    hearing.zoomTo(2);
    hearing.hearZoom(2, false);
    hearing.showFavicon("data:image/png;base64,iVBORw0KGgo=");
    hearing.refuse(REFUSED_REDIRECT);
    hearing.refuse(REFUSED_PRESS);

    expect(heard).toStrictEqual([]);
  });
});
