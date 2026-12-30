/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewNavigation, WebViewNavigationKind } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { AskedLoads } from "../../../src/app/models/asked-loads.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";

describe("AskedLoads", () => {
  const page: string = "https://one.example/";
  const loaded: PaneStatus = statusOf(page, false);
  const loading: PaneStatus = statusOf(page, true);

  function statusOf(address: string, isLoading: boolean): PaneStatus {
    const started: PaneStatus = PaneStatus.empty.show(new ViewStateEvent(address, "", true, false, false));
    return isLoading ? started : started.show(new ViewStateEvent(address, "", false, false, false));
  }

  function answer(kind: WebViewNavigationKind): () => Promise<WebViewNavigation> {
    return () => Promise.resolve(new WebViewNavigation(kind));
  }

  it("knows as many starts as it asked for, whether they come before or after the answer, and none after them", async () => {
    const loads: AskedLoads = new AskedLoads();
    const started = answer(WebViewNavigationKind.Started);

    const first = loads.ask(page, started);
    const isEarly: boolean = loads.hear(loaded, loading);
    await first;
    await loads.ask(page, started);
    await loads.ask(page, started);

    expect([isEarly, loads.hear(loading, statusOf("https://two.example/", true)), loads.hear(loading, loaded), loads.hear(loaded, loading), loads.hear(loaded, loading), loads.hear(loaded, loading)])
      .toEqual([true, false, false, true, true, false]);
  });

  it("forgets a load that didn't start, whose answer failed, or that is stopped, and every one once another page rests in the pane", async () => {
    const failure: Error = new Error("The view is gone.");
    const heard: boolean[] = [];
    for (const end of ["none", "fails", "stops", "arrives"]) {
      const loads: AskedLoads = new AskedLoads();
      const going = loads.ask(page, end === "fails" ? () => Promise.reject(failure) : answer(end === "none" ? WebViewNavigationKind.NoHistory : WebViewNavigationKind.Started));
      await going.catch((error: unknown) => expect(error).toBe(failure));
      if (end === "stops")
        loads.forget();
      else if (end === "arrives")
        loads.hear(loading, statusOf("https://two.example/", false));
      heard.push(loads.hear(loaded, loading));
    }

    expect(heard).toEqual([false, false, false, false]);
  });
});
