/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageAction } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { PageClosedException } from "../../src/exceptions/page-closed.exception.ts";
import type { PageActivity } from "../../src/models/page-activity.ts";
import { PageStops } from "../../src/models/page-stops.ts";
import { SessionPage } from "../../src/models/session-page.ts";
import type { JsonObject } from "../../src/types/json-value.ts";

describe("PageStops", () => {
  let published: JsonObject[];
  let released: string[];
  let freed: string[];
  let stops: PageStops;

  // As the tool kit does as it asks for the view to be marked as controlled.
  function begin(instance: string, session: string, action: PageAction = PageAction.Reading, scope: string = session): PageActivity {
    const control: PageActivity = stops.begin(new SessionPage(`view-of-${instance}`, instance, "workspace-1", "Scout"), session, scope, action, new AbortController().signal);
    control.mark(`view-of-${instance}`);
    return control;
  }

  function run(instance: string, session: string): PageActivity {
    const control: PageActivity = begin(instance, session);
    stops.finish(control);
    return control;
  }

  function events(): unknown[][] {
    return published.map(t => [t["instance"], t["state"]]);
  }

  beforeEach(() => {
    published = [];
    released = [];
    freed = [];
    stops = new PageStops(t => published.push(t), t => released.push(t), t => freed.push(t));
  });

  it("frees a page when told to, not by itself as its control stops, closes or ends, and only once the call that runs there ends", () => {
    run("page-1", "session-1");
    run("page-1", "session-2");
    stops.stop("page-1", true);
    run("page-2", "session-1");
    stops.close("page-2");
    stops.endSession("session-1");
    const control: PageActivity = begin("page-3", "session-3");
    stops.free("page-3");
    stops.free("page-3");
    const during: unknown[] = [[...freed], stops.isCalled("page-3"), stops.isCalled("page-1")];

    stops.finish(control);
    const resting: unknown[] = [[...freed], stops.isCalled("page-3")];
    stops.endSession("session-3");
    stops.free("page-1");

    expect([during, resting, freed]).toEqual([[[], true, false], [["page-3"], false], ["page-3", "page-1"]]);
  });

  it("frees a page as the call the person stopped there ends", () => {
    const control: PageActivity = begin("page-1", "session-1");

    stops.stop("page-1", true);
    stops.free("page-1");
    const during: string[] = [...freed];
    stops.finish(control);

    expect([during, freed]).toEqual([[], ["page-1"]]);
  });

  it("counts navigating, clicking, typing and pressing a key as moving, and no other action", () => {
    expect(Object.values(PageAction).filter(t => PageStops.isMoving(t)).sort())
      .toEqual([PageAction.Clicking, PageAction.Navigating, PageAction.PressingKey, PageAction.Typing].sort());
  });

  it("stops the current member's call only when that member is unbound", () => {
    const active = begin("page", "first");
    stops.stopShare("page", "second");
    expect(active.signal.aborted).toBe(false);
    stops.stopShare("page", "first");
    expect(active.signal.aborted).toBe(true);
  });

  it("lets go of a control's view as the control ends, by a stop, a close, its session's end once its call ends, or another session, and knows the views it holds", () => {
    run("page-1", "session-1");
    run("page-2", "session-1");
    const calling: PageActivity = begin("page-3", "session-1");
    run("page-4", "session-2");
    const held: boolean[] = [1, 2, 3, 4, 5].map(t => stops.controlsView(`view-of-page-${t}`));

    stops.stop("page-1", false);
    stops.close("page-2");
    stops.endSession("session-1");
    const beforeItsCallEnds: string[] = [...released];
    stops.finish(calling);
    run("page-4", "session-3");

    expect(held).toEqual([true, true, true, true, false]);
    expect(beforeItsCallEnds).toEqual(["view-of-page-1", "view-of-page-2"]);
    expect(released).toEqual(["view-of-page-1", "view-of-page-2", "view-of-page-3", "view-of-page-4"]);
    expect(["view-of-page-3", "view-of-page-4"].map(t => stops.controlsView(t))).toEqual([false, true]);
  });

  it("holds both the view a control marked and the one its page is in now, and lets go only of a marked one as the control ends", () => {
    const control: PageActivity = run("page-1", "session-1");
    stops.begin(new SessionPage("view-2", "page-1", "workspace-1", "Scout"), "session-1", "session-1", PageAction.Reading, new AbortController().signal);
    const held: boolean[] = ["view-of-page-1", "view-2"].map(t => stops.controlsView(t));

    control.mark(null);
    stops.finish(control);
    stops.stop("page-1", false);

    expect([held, control.viewId, released]).toEqual([[true, true], "view-2", []]);
  });

  it("counts the calls on a page that can move it, navigating, clicking, typing and pressing a key, and no other", () => {
    for (const action of Object.values(PageAction))
      stops.finish(begin("page-1", "session-1", action));
    begin("page-2", "session-1", PageAction.Clicking);

    expect([stops.movesOn("page-1"), stops.movesOn("page-2"), stops.movesOn("page-3")]).toEqual([4, 1, 0]);
  });

  it("keeps one control of a page across a session's calls, resting between them, and lists it", () => {
    const first: PageActivity = run("page-1", "session-1");
    const second: PageActivity = begin("page-1", "session-1", PageAction.Clicking);

    expect(second).toBe(first);
    expect(events()).toEqual([["page-1", "Acting"], ["page-1", "Idle"], ["page-1", "Acting"]]);
    expect(stops.activities()).toEqual([expect.objectContaining({ instance: "page-1", action: "Clicking", state: "Acting" })]);
  });

  it("ends a session's control of a page when another session calls on it", () => {
    const first: PageActivity = run("page-1", "session-1");
    const second: PageActivity = run("page-1", "session-2");

    expect(second).not.toBe(first);
    expect(events()).toEqual([["page-1", "Acting"], ["page-1", "Idle"], ["page-1", "Ended"], ["page-1", "Acting"], ["page-1", "Idle"]]);
  });

  it("ends a resting control at once when the person stops it, and a calling one once its call ends, stopping its call; another page's goes on", () => {
    const resting: PageActivity = run("page-1", "session-1");
    const calling: PageActivity = begin("page-2", "session-1");
    run("page-3", "session-1");

    stops.stop("page-1", false);
    stops.stop("page-2", false);
    const stoppedEvents: unknown[][] = events().slice(5);
    stops.finish(calling);

    expect([resting.signal.aborted, calling.signal.aborted]).toEqual([true, true]);
    expect(stoppedEvents).toEqual([["page-1", "Ended"]]);
    expect(events().slice(6)).toEqual([["page-2", "Ended"]]);
    expect(stops.activities()).toEqual([expect.objectContaining({ instance: "page-3", state: "Idle" })]);
    expect([stops.isTakenOver("page-1", "session-1", "session-1"), stops.isTakenOver("page-2", "session-1", "session-1")]).toEqual([false, false]);
  });

  it("ends a page's control when the page closes, a calling one once its call ends, and does nothing for a page with none", () => {
    run("page-1", "session-1");
    const calling: PageActivity = begin("page-2", "session-1");

    stops.close("page-1");
    stops.close("page-2");
    stops.close("page-3");
    const closedEvents: unknown[][] = events().slice(3);
    stops.finish(calling);

    expect([closedEvents, events().slice(4)]).toEqual([[["page-1", "Ended"]], [["page-2", "Ended"]]]);
    expect(calling.signal.reason).toBeInstanceOf(PageClosedException);
    expect(stops.activities()).toEqual([]);
  });

  it("ends only the call that runs in a view that closed, and keeps a resting control, whose page may open in another view", () => {
    const resting: PageActivity = run("page-1", "session-1");
    const calling: PageActivity = begin("page-2", "session-1");
    const other: PageActivity = begin("page-3", "session-1");

    stops.closeView("view-of-page-1");
    stops.closeView("view-of-page-2");
    stops.finish(calling);

    expect([resting, calling, other].map(t => t.signal.aborted)).toEqual([false, true, false]);
    expect(calling.signal.reason).toBeInstanceOf(PageClosedException);
    expect(stops.activities().map(t => t["instance"])).toEqual(["page-1", "page-3"]);
  });

  it("ends a session's controls when it ends, a calling one once its call ends, and keeps another session's", () => {
    run("page-1", "session-1");
    const calling: PageActivity = begin("page-2", "session-1");
    run("page-3", "session-2");

    stops.endSession("session-1");
    const endedEvents: unknown[][] = events().slice(5);
    stops.finish(calling);

    expect([endedEvents, events().slice(6)]).toEqual([[["page-1", "Ended"]], [["page-2", "Ended"]]]);
    expect(stops.activities()).toEqual([expect.objectContaining({ instance: "page-3" })]);
  });

  it("ends a control whose page the person took in its call, once the call ends", () => {
    const control: PageActivity = begin("page-1", "session-1");
    control.handOver();
    stops.finish(control);

    expect(events()).toEqual([["page-1", "Acting"], ["page-1", "Ended"]]);
  });

  it("counts each stop of a page, and none of another page", () => {
    stops.stop("page-1", false);
    stops.stop("page-1", true);

    expect([stops.generationOf("page-1"), stops.generationOf("page-2")]).toEqual([2, 0]);
  });

  it("takes the page from the session that last acted on it, and from each session the person took it from, until each ends", () => {
    run("page-1", "session-1");
    stops.stop("page-1", true);
    run("page-1", "session-2");
    stops.stop("page-1", true);

    expect([stops.isTakenOver("page-1", "session-1", "session-1"), stops.isTakenOver("page-1", "session-2", "session-2"), stops.isTakenOver("page-2", "session-1", "session-1")]).toEqual([true, true, false]);
    stops.endSession("session-2");
    expect([stops.isTakenOver("page-1", "session-1", "session-1"), stops.isTakenOver("page-1", "session-2", "session-2")]).toEqual([true, false]);
    stops.endSession("session-1");
    expect(stops.isTakenOver("page-1", "session-1", "session-1")).toBe(false);
  });

  it("takes nothing from a page no session acted on, or whose last session ended", () => {
    stops.stop("page-1", true);
    run("page-2", "session-1");
    run("page-3", "session-2");
    stops.endSession("session-1");

    stops.stop("page-2", true);
    stops.stop("page-3", true);

    expect([stops.isTakenOver("page-1", "session-1", "session-1"), stops.isTakenOver("page-2", "session-1", "session-1"), stops.isTakenOver("page-3", "session-2", "session-2")]).toEqual([false, false, true]);
  });

  it("gives a page back to a session the person took it from when they share it with that session again, and to no other session", () => {
    run("page-1", "session-1");
    stops.stop("page-1", true);
    run("page-1", "session-2");
    stops.stop("page-1", true);

    stops.giveBack("page-1", "session-1");

    expect([stops.isTakenOver("page-1", "session-1", "session-1"), stops.isTakenOver("page-1", "session-2", "session-2")]).toEqual([false, true]);
    stops.giveBack("page-1", "session-2");
    stops.giveBack("page-1", "session-2");
    stops.giveBack("page-2", "session-1");
    expect(stops.isTakenOver("page-1", "session-2", "session-2")).toBe(false);
  });

  it("takes the page from every session of the scope it took it from, and of no other, until the session that last acted on it ends", () => {
    const taken = (session: string, scope: string): boolean => stops.isTakenOver("page-1", session, scope);
    stops.finish(begin("page-1", "session-1", PageAction.Reading, "chat-1/scout"));
    stops.stop("page-1", true);
    const during: readonly boolean[] = [taken("session-1", "chat-1/scout"), taken("session-2", "chat-1/scout"), taken("session-3", "chat-1/dana"),
      stops.isTakenOver("page-2", "session-2", "chat-1/scout")];

    stops.endSession("session-2");
    const afterOther: boolean = taken("session-1", "chat-1/scout");
    stops.endSession("session-1");

    expect(during).toEqual([true, true, false, false]);
    expect([afterOther, taken("session-4", "chat-1/scout")]).toEqual([true, false]);
  });

  it("gives a page back to the session of a taken scope the person shares it with, until they take it over again", () => {
    const taken = (session: string): boolean => stops.isTakenOver("page-1", session, "chat-1/scout");
    stops.finish(begin("page-1", "session-1", PageAction.Reading, "chat-1/scout"));
    stops.stop("page-1", true);
    stops.giveBack("page-1", "session-2");
    const given: readonly boolean[] = [taken("session-1"), taken("session-2")];

    stops.finish(begin("page-1", "session-2", PageAction.Reading, "chat-1/scout"));
    stops.stop("page-1", true);
    const again: readonly boolean[] = [taken("session-1"), taken("session-2")];
    stops.endSession("session-1");
    const afterFirst: boolean = taken("session-2");
    stops.endSession("session-2");

    expect([given, again, afterFirst, taken("session-3")]).toEqual([[true, false], [true, true], true, false]);
  });
});
