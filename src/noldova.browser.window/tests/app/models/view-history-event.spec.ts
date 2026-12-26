/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewAction } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { ViewEventKind } from "../../../src/app/enums/view-event-kind.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { ViewEvent } from "../../../src/app/models/view-event.ts";
import { ViewHistoryEvent } from "../../../src/app/models/view-history-event.ts";
import { PaneHearing } from "../../../src/app/services/pane-hearing.ts";

describe("ViewHistoryEvent", () => {
  it("keeps whether the person asked for the page before or after, as a view event of its kind", () => {
    const event: ViewHistoryEvent = new ViewHistoryEvent(WebViewAction.Forward);

    expect(event).toBeInstanceOf(ViewEvent);
    expect([event.kind, event.action]).toEqual([ViewEventKind.History, WebViewAction.Forward]);
  });

  it("changes nothing shown, and tells the hearing's history listeners of the press", () => {
    const event: ViewHistoryEvent = new ViewHistoryEvent(WebViewAction.Back);
    const changes: ViewEvent[] = [];
    const hearing: PaneHearing = new PaneHearing(t => changes.push(t));
    const presses: ViewHistoryEvent[] = [];
    hearing.onHistory(t => presses.push(t));

    event.followIn(hearing);

    expect(event.applyTo(PaneStatus.empty)).toBe(PaneStatus.empty);
    expect([presses, changes]).toStrictEqual([[event], []]);
  });
});
