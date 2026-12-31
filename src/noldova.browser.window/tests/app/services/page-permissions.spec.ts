/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewEvent, WebViewEventKind, WebViewPermission, WebViewPermissionAnswer } from "@noldova/desktop.protocol";
import { WebViewDismissal } from "@noldova/desktop.window";
import { beforeEach, describe, expect, it } from "vitest";

import { ViewCloseEvent } from "../../../src/app/models/view-close-event.ts";
import { ViewLoadFailureEvent } from "../../../src/app/models/view-load-failure-event.ts";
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
    const late = permissions.used();
    ask("2", ["Camera", "Microphone"]);
    view.answersPermission = () => {
      view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
      return Promise.resolve(false);
    };
    await answerAsync(WebViewPermissionAnswer.Allow);

    expect([late, permissions.used()]).toEqual([[], ["Camera"]]);
  });

  it("keeps the device when it isn't known whether the answer was taken", async () => {
    ask("1", ["Camera"]);
    view.answersPermission = () => Promise.reject(new Error("No answer came."));

    await expect(answerAsync(WebViewPermissionAnswer.Allow)).rejects.toThrow("No answer came.");
    expect(permissions.used()).toEqual(["Camera"]);
  });

  it("keeps the device while the tab stays on the site: when its page loads again, at another part of it, and on the way back", async () => {
    ask("1", ["Camera"]);
    await answerAsync(WebViewPermissionAnswer.AllowOnce);
    const used: unknown[] = [];
    for (const address of [`${SITE}/call`, `${SITE}/call#people`, `${SITE}/call`]) {
      show(address, true);
      show(address);
      used.push(permissions.used());
    }

    expect(used).toEqual([["Camera"], ["Camera"], ["Camera"]]);
  });

  it("keeps the devices when the system refuses one, since the page may have the other", async () => {
    ask("1", ["Microphone"]);
    await answerAsync(WebViewPermissionAnswer.Allow);
    view.emitOther(WebViewEventKind.RequestRefused, { request: "systemPermission", origin: SITE });

    expect(permissions.used()).toEqual(["Microphone"]);
  });

  it("keeps a device the person takes back until a new document has loaded, through a load that leaves the page there and their clicks", () => {
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera", "Microphone"] });
    permissions.takeBack(SITE, WebViewPermission.Camera);
    show(`${SITE}/call`, true);
    show(`${SITE}/call`);
    view.raiseDismissal(WebViewDismissal.Click);
    const stayed = permissions.used();
    view.raiseDismissal(WebViewDismissal.Navigation);
    show(`${SITE}/call`, true);
    const loading = permissions.used();
    show(`${SITE}/call`);

    expect([stayed, loading, permissions.used(), view.dismissalWatches]).toEqual([["Camera", "Microphone"], ["Camera", "Microphone"], ["Microphone"], 0]);
  });

  it("keeps a device the person takes back through a load that failed, until a new document has loaded", () => {
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    permissions.takeBack(SITE, WebViewPermission.Camera);
    show(`${SITE}/call`, true);
    view.raiseDismissal(WebViewDismissal.Navigation);
    view.emit(new ViewLoadFailureEvent(`${SITE}/call`, -354, "ERR_CONTENT_LENGTH_MISMATCH"));
    show(`${SITE}/call`);
    const failed = permissions.used();
    view.raiseDismissal(WebViewDismissal.Navigation);
    show(`${SITE}/call`);

    expect([failed, permissions.used()]).toEqual([["Camera"], []]);
  });

  it("keeps a device the person takes back after their Escape, which only the first time isn't the page's", () => {
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    permissions.takeBack(SITE, WebViewPermission.Camera);
    view.raiseDismissal(WebViewDismissal.Escape);

    expect([permissions.used(), view.dismissalWatches]).toEqual([["Camera"], 0]);
  });

  it("keeps a device the person takes back when the site used it again since, or when it was another site's or another device", () => {
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    permissions.takeBack(SITE, WebViewPermission.Camera);
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    view.raiseDismissal(WebViewDismissal.Navigation);
    show(`${SITE}/call`);
    const again = permissions.used();
    permissions.takeBack("https://other.example", WebViewPermission.Camera);
    permissions.takeBack(SITE, WebViewPermission.Microphone);
    view.raiseDismissal(WebViewDismissal.Navigation);
    show(`${SITE}/call`);

    expect([again, permissions.used()]).toEqual([["Camera"], ["Camera"]]);
  });

  it("takes the device away once an agent controls the tab, where no earlier answer counts, but not when it stops", () => {
    const used: unknown[] = [];
    for (const isControlled of [false, true]) {
      view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
      view.emitOther(WebViewEventKind.Controlled, { isControlled });
      used.push(permissions.used());
    }

    expect(used).toEqual([["Camera"], []]);
  });

  it("takes every device away once its page has ended, also one the event does not name, and shows one again once the site uses it", () => {
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera", "Microphone"] });
    const hasEnded: () => boolean = permissions.watchEnds();
    view.emitOther(WebViewEventKind.DevicesEnded, { origin: "https://other.example", permissions: ["Camera"] });
    const other = permissions.used();
    view.emitOther(WebViewEventKind.DevicesEnded, { origin: SITE, permissions: ["Camera"] });
    const camera = permissions.used();
    view.emitOther(WebViewEventKind.PermissionUsed, { origin: SITE, permissions: ["Camera"] });
    const again = permissions.used();
    view.emitOther(WebViewEventKind.DevicesEnded, { origin: SITE, permissions: ["Camera", "Microphone"] });

    expect([other, camera, again, permissions.used()]).toEqual([["Camera", "Microphone"], [], ["Camera"], []]);
    expect([hasEnded(), permissions.watchEnds()()]).toEqual([true, false]);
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
