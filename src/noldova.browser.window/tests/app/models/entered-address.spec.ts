/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { EnteredAddress } from "../../../src/app/models/entered-address.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";

describe("EnteredAddress", () => {
  const url: string = "https://two.example/";
  const loaded: PaneStatus = PaneStatus.empty.show(stateOf("https://one.example/", true)).show(stateOf("https://one.example/", false));
  const loading: PaneStatus = loaded.show(stateOf("https://one.example/", true));

  function stateOf(address: string, isLoading: boolean): ViewStateEvent {
    return new ViewStateEvent(address, "", isLoading, false, false);
  }

  it("waits while the page before it stays and changes its title, also in a new tab, whose view starts blank", () => {
    const entered: EnteredAddress = new EnteredAddress(url, loaded);
    const first: EnteredAddress = new EnteredAddress(url, PaneStatus.empty);

    expect([entered.isOver(loaded.show(new ViewStateEvent("https://one.example/", "News", false, false, false)), false), entered.isOver(loading, true),
      first.isOver(PaneStatus.empty.show(stateOf("about:blank", true)), true)]).toEqual([false, false, false]);
  });

  it("is over once another address shows, or its load ended, or the page before it crashed", () => {
    const ended: EnteredAddress = new EnteredAddress(url, loaded);
    ended.isOver(loading, true);

    expect([new EnteredAddress(url, loaded).isOver(loading.show(stateOf(url, true)), false), ended.isOver(loaded, false), new EnteredAddress(url, loaded).isOver(loaded.crash(), false)])
      .toEqual([true, true, true]);
  });

  it("takes the end of an earlier load for its own only once its navigation started", () => {
    const entered: EnteredAddress = new EnteredAddress(url, loading);

    expect([entered.isOver(loaded, false), entered.isOver(loaded, true)]).toEqual([false, true]);
  });

  it("lets the end of the load before it pass once where its site led on from there, and is over with its own", () => {
    const entered: EnteredAddress = new EnteredAddress(url, loading, true);
    const ends: readonly boolean[] = [entered.isOver(loading, true), entered.isOver(loaded, false), entered.isOver(loaded, true), entered.isOver(loading, false), entered.isOver(loaded, false)];

    expect(ends).toEqual([false, false, false, false, true]);
  });

  it("lets the end of a new tab's first load pass once too, which leaves the tab empty", () => {
    const first: PaneStatus = PaneStatus.empty.show(stateOf("about:blank", true));
    const entered: EnteredAddress = new EnteredAddress(url, first, true);
    const ends: readonly boolean[] = [first, PaneStatus.empty, first, PaneStatus.empty].map(t => entered.isOver(t, false));

    expect(ends).toEqual([false, false, false, true]);
  });

  it("has no end to let pass where the load before it had ended already", () => {
    const entered: EnteredAddress = new EnteredAddress(url, loaded, true);
    entered.isOver(loading, true);

    expect(entered.isOver(loaded, false)).toBe(true);
  });

  it("waits past the end of a load whose site led on to another one, until that one is refused or arrives", () => {
    const entered: EnteredAddress = new EnteredAddress(url, loaded);
    entered.isOver(loading, true);
    const wasPassing: boolean = entered.isPassing;
    entered.pass();

    expect([wasPassing, entered.isPassing]).toEqual([false, true]);
    expect([entered.isOver(loaded, true), entered.isOver(loaded.refuse("https://three.example"), true), entered.isOver(loading.show(stateOf("https://three.example/", true)), true)])
      .toEqual([false, true, true]);
  });
});
