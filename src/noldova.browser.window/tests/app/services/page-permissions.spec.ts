/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewEvent, WebViewEventKind, WebViewPermissionAnswer } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { ViewCloseEvent } from "../../../src/app/models/view-close-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { PagePermissions } from "../../../src/app/services/page-permissions.ts";
import { PaneController } from "../../../src/app/services/pane-controller.ts";
import { FakeWebView, FakeWebViews } from "../../fixtures/fake-web-views.fixture.ts";

const SITE: string = "https://photos.example.com";

describe("PagePermissions", () => {
  let view: FakeWebView;
  let controller: PaneController;
  let permissions: PagePermissions;

  function ask(id: string, asked: readonly string[], canRemember: boolean = true): void {
    view.emitOther(WebViewEventKind.PermissionRequested, { id, origin: SITE, permissions: [...asked], fromPress: true, canRemember });
  }

  function malformed(kind: WebViewEventKind, details: WebViewEvent["details"]): WebViewEvent {
    return { module: "browser", view: "view-1", kind, details, toJson: () => ({}) };
  }

  function show(address: string, isLoading: boolean = false): void {
    view.emit(new ViewStateEvent(address, "Photos", isLoading, false, false));
  }

  async function answerAsync(answer: WebViewPermissionAnswer): Promise<void> {
    const question = permissions.question();
    if (!Object.isNull(question))
      await permissions.answerAsync(question, answer);
  }

  beforeEach(() => {
    view = new FakeWebViews().open("links");
    controller = new PaneController(view);
    permissions = PagePermissions.of(controller);
    show(`${SITE}/call`);
  });

  it("shows one question at a time, the next once the first is answered or settled, and none that names nothing it knows", async () => {
    ask("1", ["Camera", "Microphone"]);
    ask("2", ["ClipboardRead"], false);
    ask("3", ["Microphone"]);
    for (const details of [{ id: "4", origin: SITE, permissions: ["Smell"] }, { id: 5, origin: SITE, permissions: ["Camera"] }, { id: "6", permissions: ["Camera"] }])
      view.send(malformed(WebViewEventKind.PermissionRequested, details));
    view.send(malformed(WebViewEventKind.PermissionUsed, { permissions: ["Camera"] }));
    view.send(malformed(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: "Camera" }));
    const first = permissions.question();
    await answerAsync(WebViewPermissionAnswer.Block);
    const second = permissions.question();
    view.emitOther(WebViewEventKind.PermissionSettled, { id: "2" });
    const third = permissions.question();
    view.emitOther(WebViewEventKind.PermissionSettled, { id: "3" });

    expect([first, second, third].map(t => [t?.id, t?.origin, t?.permissions, t?.canRemember])).toEqual([
      ["1", SITE, ["Camera", "Microphone"], true], ["2", SITE, ["ClipboardRead"], false], ["3", SITE, ["Microphone"], true]
    ]);
    expect([permissions.question(), view.answers, permissions.used()]).toEqual([null, ["1 Block"], []]);
  });

  it("shows a device from the person's yes, or an earlier one, until the tab leaves the site", async () => {
    let changes: number = 0;
    const stop: () => void = permissions.onUsedChanged(() => changes++);
    ask("1", ["Microphone"]);
    await answerAsync(WebViewPermissionAnswer.AllowOnce);
    const once = permissions.used();
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["ClipboardRead"] });
    show(`${SITE}/other`);
    const both = permissions.used();
    show("https://other.example/");
    const left = permissions.used();
    stop();
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: "https://other.example", permissions: ["Camera"] });

    expect([once, both, left, changes]).toEqual([["Microphone"], ["Camera", "Microphone"], [], 3]);
  });

  it("shows no device for an answer that came too late", async () => {
    ask("1", ["Camera"]);
    view.answersPermission = () => Promise.resolve(false);
    await answerAsync(WebViewPermissionAnswer.Allow);

    expect(permissions.used()).toEqual([]);
  });

  it("takes the device away once the page loaded again, but not when the load stops or never starts, and keeps one the new page got meanwhile", async () => {
    const use = (): void => view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    use();
    permissions.noteStart();
    show(`${SITE}/call`, true);
    permissions.noteStay();
    show(`${SITE}/call`);
    const stopped = permissions.used();
    permissions.noteStart();
    show(`${SITE}/call`, true);
    const loading = permissions.used();
    show(`${SITE}/call`);
    const loaded = permissions.used();
    use();
    permissions.noteStart();
    show(`${SITE}/call`, true);
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Microphone"] });
    show(`${SITE}/call`);

    expect([stopped, loading, loaded, permissions.used()]).toEqual([["Camera"], ["Camera"], [], ["Microphone"]]);
  });

  it("ends everything once the page crashes or its view closes", () => {
    for (const end of [() => view.crash(), () => view.emit(new ViewCloseEvent())]) {
      view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
      ask("1", ["Microphone"]);
      end();

      expect([permissions.question(), permissions.used()]).toEqual([null, []]);
    }
  });
});
