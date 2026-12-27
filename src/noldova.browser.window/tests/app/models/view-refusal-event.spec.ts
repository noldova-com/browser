/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AddressLimits } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { RefusalCause } from "../../../src/app/enums/refusal-cause.ts";
import { ViewEventKind } from "../../../src/app/enums/view-event-kind.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { ViewEvent } from "../../../src/app/models/view-event.ts";
import { ViewRefusalEvent } from "../../../src/app/models/view-refusal-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { PaneHearing } from "../../../src/app/services/pane-hearing.ts";

describe("ViewRefusalEvent", () => {
  it("keeps the refused address, its origin and whether a redirect led there, as a view event of its kind, not started by the person's click unless told", () => {
    const event: ViewRefusalEvent = new ViewRefusalEvent("https://refused.example/", "https://refused.example", true);

    expect(event).toBeInstanceOf(ViewEvent);
    expect([event.kind, event.address, event.origin, event.isRedirect, event.isFromPress]).toEqual([ViewEventKind.NavigationRefused, "https://refused.example/", "https://refused.example", true, false]);
    expect(new ViewRefusalEvent("https://refused.example/", "https://refused.example", false, true).isFromPress).toBe(true);
  });

  it("gives the site's name as the cause in a tab that opens any public site, but not for an address no tab opens", () => {
    const causes: RefusalCause[] = ["https://refused.example/", "https://user@refused.example/", `https://refused.example/${"a".repeat(AddressLimits.maximumUrlLength)}`, "no address"]
      .map(t => new ViewRefusalEvent(t, "https://refused.example", false).applyTo(PaneStatus.empty, false).refusalCause);

    expect(causes).toEqual([RefusalCause.Name, RefusalCause.Address, RefusalCause.Address, RefusalCause.Address]);
  });

  it("gives the site's name as the cause for a site the tab may open that is unreachable, also in a tab that keeps to its workspace's sites", () => {
    const refuse = (address: string, isUnreachable: boolean): RefusalCause => new ViewRefusalEvent(address, "https://refused.example", false, false, isUnreachable).applyTo(PaneStatus.empty).refusalCause;

    expect([refuse("https://refused.example/", true), refuse("https://refused.example/", false), refuse("https://user@refused.example/", true)])
      .toEqual([RefusalCause.Name, RefusalCause.Sites, RefusalCause.Address]);
  });

  it("refuses its origin as the page's own navigation, holding the page's load unless the pane is loading, and has the hearing change the status by it", () => {
    const event: ViewRefusalEvent = new ViewRefusalEvent("https://refused.example/", "https://refused.example", false);
    const loading: PaneStatus = PaneStatus.empty.apply(new ViewStateEvent("https://one.example/", "", true, false, false));
    const changes: ViewEvent[] = [];
    const hearing: PaneHearing = new PaneHearing(t => changes.push(t));

    event.followIn(hearing);

    expect([event.applyTo(PaneStatus.empty), event.applyTo(loading)]).toStrictEqual([PaneStatus.empty.refuse("https://refused.example", true, null, RefusalCause.Sites),
      loading.refuse("https://refused.example", false, null, RefusalCause.Sites)]);
    expect(changes).toStrictEqual([event]);
  });
});
