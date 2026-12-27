/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewEvent, WebViewEventKind } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { ViewCloseEvent } from "../../../src/app/models/view-close-event.ts";
import { PageSecurityKeys } from "../../../src/app/services/page-security-keys.ts";
import { PaneController } from "../../../src/app/services/pane-controller.ts";
import { FakeWebView, FakeWebViews } from "../../fixtures/fake-web-views.fixture.ts";

const SITE: string = "https://shop.example.com";

describe("PageSecurityKeys", () => {
  let view: FakeWebView;
  let controller: PaneController;
  let keys: PageSecurityKeys;

  function ask(id: string, accounts: readonly string[] = [], frameOrigin: string | null = null): void {
    view.emitOther(WebViewEventKind.SecurityKeyRequested, { id, origin: SITE, frameOrigin, accounts: accounts.map(t => ({ id: `${t}-id`, name: t })) });
  }

  function malformed(details: WebViewEvent["details"]): WebViewEvent {
    return { module: "browser", view: "view-1", kind: WebViewEventKind.SecurityKeyRequested, details, toJson: () => ({}) };
  }

  function shown(): readonly unknown[] | null {
    const request = keys.request();
    return Object.isNull(request) ? null : [request.id, request.origin, request.frameOrigin, request.accounts.map(t => t.name)];
  }

  async function answerAsync(account: string | null): Promise<void> {
    const request = keys.request();
    if (!Object.isNull(request))
      await keys.answerAsync(request, account);
  }

  beforeEach(() => {
    view = new FakeWebViews().open("links");
    controller = new PaneController(view);
    keys = PageSecurityKeys.of(controller);
  });

  it("shows one request at a time, the next once the first is answered or settled, and none without its id and site", async () => {
    view.send(malformed({ id: 1, origin: SITE }));
    view.send(malformed({ id: "0" }));
    const states: (readonly unknown[] | null)[] = [shown()];
    ask("1");
    ask("2", [], "https://bank.example.org");
    ask("3");
    states.push(shown());
    await answerAsync(null);
    states.push(shown());
    view.emitOther(WebViewEventKind.SecurityKeySettled, { id: "2" });
    states.push(shown());
    view.emitOther(WebViewEventKind.SecurityKeySettled, { id: "3" });
    states.push(shown());

    expect(states).toEqual([null, ["1", SITE, null, []], ["2", SITE, "https://bank.example.org", []], ["3", SITE, null, []], null]);
    expect(view.keyAnswers).toEqual(["1 cancelled"]);
  });

  it("shows a request that names no accounts as one without any", () => {
    view.send(malformed({ id: "1", origin: SITE }));

    expect(shown()).toEqual(["1", SITE, null, []]);
  });

  it("shows the accounts in the request's own place once the key holds several, and signs in with the chosen one", async () => {
    ask("1");
    ask("2");
    ask("1", ["Ada", "Grace"]);
    const accounts = shown();
    await answerAsync("Grace-id");

    expect([accounts, shown(), view.keyAnswers]).toEqual([["1", SITE, null, ["Ada", "Grace"]], ["2", SITE, null, []], ["1 Grace-id"]]);
  });

  it.each([["its view closes", (t: FakeWebView): void => t.emit(new ViewCloseEvent())], ["its page crashes", (t: FakeWebView): void => t.crash()]])("shows nothing any more once %s", (_reason, end) => {
    ask("1");
    end(view);

    expect(shown()).toBeNull();
  });

  it("is the same for each reader of a pane, and answers nothing for a pane without a view", async () => {
    const empty: PageSecurityKeys = PageSecurityKeys.of(new PaneController(null));
    ask("1");
    const request = keys.request();
    if (!Object.isNull(request))
      await empty.answerAsync(request, null);

    expect([PageSecurityKeys.of(controller) === keys, view.keyAnswers]).toEqual([true, []]);
  });
});
