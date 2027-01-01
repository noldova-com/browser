/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewEvent, WebViewEventKind } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { AppLinkQuestion } from "../../../src/app/models/app-link-question.ts";
import { ViewCloseEvent } from "../../../src/app/models/view-close-event.ts";
import { PageAppLinks } from "../../../src/app/services/page-app-links.ts";
import { PaneController } from "../../../src/app/services/pane-controller.ts";
import { FakeWebView, FakeWebViews } from "../../fixtures/fake-web-views.fixture.ts";

const SITE: string = "https://meet.example.com";

describe("PageAppLinks", () => {
  let view: FakeWebView;
  let controller: PaneController;
  let links: PageAppLinks;

  function ask(id: string, app: string = "Example Meetings"): AppLinkQuestion {
    view.emitOther(WebViewEventKind.AppLinkRequested, { id, origin: SITE, scheme: "example-meetings", app });
    const question: AppLinkQuestion | null = links.question();
    if (Object.isNull(question))
      throw new Error("The page asks nothing.");
    return question;
  }

  function malformed(details: WebViewEvent["details"]): WebViewEvent {
    return { module: "browser", view: "view-1", kind: WebViewEventKind.AppLinkRequested, details, toJson: () => ({}) };
  }

  beforeEach(() => {
    view = new FakeWebViews().open("links");
    controller = new PaneController(view);
    links = PageAppLinks.of(controller);
  });

  it("shows the question Noldova Desktop asks last, until it is settled, and none without its id, site and app", () => {
    for (const details of [{ id: 1, origin: SITE, app: "A" }, { id: "0", app: "A" }, { id: "0", origin: SITE }])
      view.send(malformed(details));
    const shown: unknown[] = [links.question()];
    shown.push(ask("1"), ask("2", "Example Chat"));
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "1" });
    shown.push(links.question());
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "2" });
    shown.push(links.question());
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "2" });

    const last: AppLinkQuestion = new AppLinkQuestion("2", SITE, "Example Chat");
    expect(shown).toEqual([null, new AppLinkQuestion("1", SITE, "Example Meetings"), last, last, null]);
  });

  it("gives Noldova Desktop each answer once, and none to a question that ended or that another one took the place of", async () => {
    const first: AppLinkQuestion = ask("1");
    const second: AppLinkQuestion = ask("2");
    await links.answerAsync(first, true);
    const kept: AppLinkQuestion | null = links.question();
    await links.answerAsync(second, true);
    await links.answerAsync(second, true);
    await links.answerAsync(ask("3"), false);
    const settled: AppLinkQuestion = ask("4");
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "4" });
    await links.answerAsync(settled, true);

    expect([kept === second, links.question(), view.appAnswers]).toEqual([true, null, ["2 opened", "3 cancelled"]]);
  });

  it.each([["its view closes", (t: FakeWebView): void => t.emit(new ViewCloseEvent())], ["its page crashes", (t: FakeWebView): void => t.crash()]])("shows nothing any more once %s", (_reason, end) => {
    ask("1");
    end(view);

    expect(links.question()).toBeNull();
  });

  it("is the same for each reader of a pane, and answers nothing where the view takes no answer", async () => {
    Object.assign(view, { answerAppLinkAsync: undefined });
    await links.answerAsync(ask("1"), true);
    const empty: PageAppLinks = PageAppLinks.of(new PaneController(null));
    empty.hear(malformed({ id: "2", origin: SITE, app: "A" }));
    const question: AppLinkQuestion | null = empty.question();
    if (!Object.isNull(question))
      await empty.answerAsync(question, true);

    expect([PageAppLinks.of(controller) === links, question?.id, empty.question(), view.appAnswers]).toEqual([true, "2", null, []]);
  });
});
