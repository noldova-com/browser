/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { TypedLoad } from "../../../src/app/models/typed-load.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";

describe("TypedLoad", () => {
  const page: string = "https://one.example/";
  const loading: PaneStatus = PaneStatus.empty.show(stateOf(page, true));
  const loaded: PaneStatus = loading.show(stateOf(page, false));

  function stateOf(address: string, isLoading: boolean, title: string = ""): ViewStateEvent {
    return new ViewStateEvent(address, title, isLoading, false, false);
  }

  it("starts with its entry, no redirect and its own navigation waiting for the bridge's answer", () => {
    const entry: object = {};
    const load: TypedLoad = new TypedLoad(entry);

    expect([load.entry === entry, load.hops, load.isOver(loaded), load.address]).toEqual([true, 0, false, null]);
  });

  it("counts each redirect it follows, and is over once every navigation it waits for is answered and nothing loads", () => {
    const load: TypedLoad = new TypedLoad({});
    load.follow();
    load.follow();
    load.answer(true);
    load.answer(true);
    const isOverEarly: boolean = load.isOver(loaded);
    load.answer(true);

    expect([load.hops, isOverEarly, load.isOver(loading), load.isOver(loaded)]).toEqual([2, false, false, true]);
  });

  it("isn't over while the page before it still shows, until its load is told of", () => {
    const load: TypedLoad = new TypedLoad({});
    load.start("https://two.example/", loaded);
    load.answer(true);

    expect([load.isOver(loaded), load.isOver(loaded.show(stateOf(page, false, "News"))), load.isOver(loading), load.isOver(loaded)]).toEqual([false, false, false, true]);
  });

  it("is over with the answer where the navigation didn't start, an earlier load was still going, or the address stays on the page", () => {
    const isOverAfter = (url: string, status: PaneStatus, isStarted: boolean): boolean => {
      const load: TypedLoad = new TypedLoad({});
      load.start(url, status);
      load.answer(isStarted);
      return load.isOver(loaded);
    };

    expect([isOverAfter(page, loaded, false), isOverAfter("https://two.example/", loading, true), isOverAfter(`${page}#prices`, loaded, true)]).toEqual([true, true, true]);
  });
});
