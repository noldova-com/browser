/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "../../src/types/json-value.ts";
import { ToolBench } from "./tool-bench.fixture.ts";

// A page that, while it handles an input, asks to navigate its main frame to its help page, as a link's click or a form's Enter does.
export class RequestedNavigation {
  public static readonly URL: string = "https://shop.test/help/";
  public static readonly TITLE: string = "Help";
  private static readonly LEFT_TITLE: string = "Cart";
  public static readonly LOAD_MILLISECONDS: number = 1_000;

  // The input is the call of `method` whose `type` is `type`. The help page commits and loads `LOAD_MILLISECONDS` after it on the test's
  // fake clock, after the call's own reads, unless `isLoading` keeps it loading.
  public static serve(bench: ToolBench, method: string, type: string, isLoading: boolean = false): void {
    let isRequested: boolean = false;
    bench.surface.answerWith(method, (params: JsonObject) => {
      if (params["type"] === type && !isRequested) {
        isRequested = true;
        bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameRequestedNavigation",
          { frameId: "F1", reason: "anchorClick", url: RequestedNavigation.URL, disposition: "currentTab" });
        if (!isLoading)
          setTimeout(() => RequestedNavigation.load(bench), RequestedNavigation.LOAD_MILLISECONDS);
      }
      return {};
    });
  }

  // The page asks only while the answer to the input reads its title, as a busy page does that handles the input late. With `isStarting` the
  // engine starts the navigation at once, so the title's read waits for the help page; otherwise that read ends first, with the shop's title.
  // The page at `url`, by default the help page, commits and loads `LOAD_MILLISECONDS` later on the test's fake clock, unless `isLoading`
  // keeps it loading.
  public static serveLate(bench: ToolBench, isStarting: boolean, isLoading: boolean = false, url: string = RequestedNavigation.URL): void {
    let isRequested: boolean = false;
    bench.surface.answerWith("Accessibility.getFullAXTree", () => {
      if (!bench.methods.some(t => t.startsWith("Input.")))
        return RequestedNavigation.titleTree(RequestedNavigation.LEFT_TITLE);
      if (isRequested)
        return new Promise<JsonObject>(() => undefined);
      isRequested = true;
      const titled: PromiseWithResolvers<JsonObject> = Promise.withResolvers<JsonObject>();
      bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameRequestedNavigation",
        { frameId: "F1", reason: "formSubmissionGet", url, disposition: "currentTab" });
      if (isStarting)
        RequestedNavigation.start(bench, url);
      else
        titled.resolve(RequestedNavigation.titleTree(RequestedNavigation.LEFT_TITLE));
      if (!isLoading)
        setTimeout(() => {
          if (!isStarting)
            RequestedNavigation.start(bench, url);
          RequestedNavigation.commit(bench, url);
          titled.resolve(RequestedNavigation.titleTree(RequestedNavigation.TITLE));
        }, RequestedNavigation.LOAD_MILLISECONDS);
      return titled.promise;
    });
  }

  private static load(bench: ToolBench): void {
    RequestedNavigation.start(bench, RequestedNavigation.URL);
    RequestedNavigation.commit(bench, RequestedNavigation.URL);
  }

  private static titleTree(title: string): JsonObject {
    return { nodes: [{ nodeId: "1", role: { value: "RootWebArea" }, name: { value: title } }] };
  }

  private static start(bench: ToolBench, url: string): void {
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameStartedNavigating",
      { frameId: "F1", url, loaderId: "L2", navigationType: "differentDocument" });
  }

  private static commit(bench: ToolBench, url: string): void {
    bench.surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L2", url, securityOrigin: new URL(url).origin } } });
    bench.surface.answer("Accessibility.getFullAXTree", RequestedNavigation.titleTree(RequestedNavigation.TITLE));
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameNavigated", { frame: { id: "F1", loaderId: "L2", url } });
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.loadEventFired", { timestamp: 2 });
  }
}
