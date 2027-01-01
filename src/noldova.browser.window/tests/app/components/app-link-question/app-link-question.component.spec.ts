/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WebViewEventKind } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { type AnnouncementPoliteness, Announcer } from "@noldova/ui.components.angular";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { AppLinkQuestionComponent } from "../../../../src/app/components/app-link-question/app-link-question.component.ts";
import { PageAppLinks } from "../../../../src/app/services/page-app-links.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { HeardObserver } from "../../../fixtures/heard-observer.fixture.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";

describe("AppLinkQuestionComponent", () => {
  let fixture: ComponentFixture<AppLinkQuestionComponent>;
  let element: HTMLElement;
  let view: FakeWebView;
  let said: string[];
  let leaves: number;
  let now: number;

  async function drawAsync(): Promise<void> {
    await fixture.whenStable();
    await vi.waitFor(() => expect(HeardObserver.unheard).toBe(0));
    await fixture.whenStable();
  }

  async function askAsync(id: string, app: string = "Example Meetings"): Promise<void> {
    view.emitOther(WebViewEventKind.AppLinkRequested, { id, origin: "https://meet.example.com", scheme: "example-meetings", app });
    await drawAsync();
  }

  function button(label: string): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = [...element.querySelectorAll("button")].find(t => t.textContent?.trim() === label);
    if (Object.isUndefined(found))
      throw new Error(`The row has no ${label}.`);
    return found;
  }

  function startMouse(shown: HTMLButtonElement): void {
    shown.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  }

  function endMouse(shown: HTMLButtonElement): void {
    shown.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  }

  // As the engine does: a key that the page doesn't keep to itself presses the button.
  function pressEnter(shown: HTMLButtonElement, isRepeated: boolean): void {
    if (shown.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat: isRepeated, bubbles: true, cancelable: true })))
      shown.click();
  }

  function shown(): readonly unknown[] {
    return [element.querySelector(".nol-browser-app-link-message")?.textContent?.trim(), element.querySelector("[role=group]")?.getAttribute("aria-label"),
      [...element.querySelectorAll("button")].map(t => t.textContent?.trim())];
  }

  beforeEach(async () => {
    now = 1000;
    leaves = 0;
    const isInFront: WritableSignal<boolean> = signal(true);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.shown, useValue: isInFront }, { provide: WindowPartTokens.windowInFront, useValue: isInFront }] });
    vi.stubGlobal("IntersectionObserver", HeardObserver);
    vi.spyOn(performance, "now").mockImplementation(() => now);
    said = [];
    vi.spyOn(TestBed.inject(Announcer), "announce").mockImplementation((message: string, _politeness?: AnnouncementPoliteness) => void said.push(message));
    view = new FakeWebViews().open("links");
    fixture = TestBed.createComponent(AppLinkQuestionComponent);
    fixture.componentRef.setInput("links", PageAppLinks.of(new PaneController(view)));
    fixture.componentInstance.focusLeaving.subscribe(() => leaves++);
    element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    element.remove();
  });

  it("names the site and the app, says each question once, the same one again too, and goes when it is settled", async () => {
    const message: string = "meet.example.com wants to open the app Example Meetings.";
    const rows: (readonly unknown[])[] = [shown()];
    await askAsync("1");
    rows.push(shown());
    await askAsync("2");
    rows.push(shown());
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "2" });
    await fixture.whenStable();
    rows.push(shown());

    const none: readonly unknown[] = [undefined, undefined, []];
    const asked: readonly unknown[] = [message, message, ["Cancel", "Open"]];
    expect([rows, said]).toEqual([[none, asked, asked, none], [message, message]]);
  });

  it("draws its mark in the kit's icon color", async () => {
    await askAsync("1");
    const icons: readonly HTMLElement[] = [...element.querySelectorAll<HTMLElement>(".nol-browser-app-link-glyph")];

    expect(icons.map(t => t.textContent)).toEqual(["open_in_new"]);
    await IconColorFixture.expectKitColorAsync(...icons);
    IconColorFixture.expectKitSize(...icons);
  });

  it("takes no press until the row was in view for half a second, nor one that began before", async () => {
    await askAsync("1");
    button("Open").click();
    now += 499;
    button("Cancel").click();
    startMouse(button("Open"));
    now += 1;
    endMouse(button("Open"));
    const early: readonly string[] = [...view.appAnswers];
    startMouse(button("Open"));
    endMouse(button("Open"));
    await askAsync("2");
    now += 500;
    button("Cancel").click();

    expect([early, view.appAnswers]).toEqual([[], ["1 opened", "2 cancelled"]]);
  });

  it("opens with a click that no press came before, as a screen reader gives", async () => {
    await askAsync("1");
    now += 500;
    button("Open").click();

    expect(view.appAnswers).toEqual(["1 opened"]);
  });

  it.each(["cancelled", "let go of elsewhere", "on a question another took the place of"])("opens with a screen reader's click after an early press that was %s", async way => {
    await askAsync("1");
    startMouse(button("Open"));
    if (way === "cancelled")
      button("Open").dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
    else if (way === "let go of elsewhere")
      document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    else
      await askAsync("2");
    now += 500;
    button("Open").click();

    expect(view.appAnswers).toEqual([way.startsWith("on") ? "2 opened" : "1 opened"]);
  });

  it("opens nothing for a key that went down early, and opens with the click after one that ended elsewhere or was another key", async () => {
    await askAsync("1");
    const down = (key: string): boolean => button("Open").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    down(" ");
    now += 500;
    button("Open").click();
    const early: readonly string[] = [...view.appAnswers];
    await askAsync("2");
    down(" ");
    button("Open").dispatchEvent(new FocusEvent("blur"));
    now += 500;
    button("Open").click();
    await askAsync("3");
    down("Shift");
    now += 500;
    button("Open").click();

    expect([early, view.appAnswers]).toEqual([[], ["2 opened", "3 opened"]]);
  });

  // The engine gets these keys as from a keyboard, and presses the button itself.
  it.each(["Shift", "Control", "Alt"])("keeps the time a held Space went down through a press of %s", async key => {
    await askAsync("1");
    button("Open").focus();
    await userEvent.keyboard("[Space>]");
    now += 500;
    await userEvent.keyboard(`{${key}>}{/${key}}[/Space]`);
    const early: readonly string[] = [...view.appAnswers];
    await userEvent.keyboard("[Space>]");
    await userEvent.keyboard(`{${key}>}{/${key}}[/Space]`);

    expect([early, view.appAnswers]).toEqual([[], ["1 opened"]]);
  });

  it("gives each question buttons of its own, and a press on the ones before answers nothing", async () => {
    await askAsync("1");
    const before: HTMLButtonElement = button("Open");
    now += 500;
    startMouse(before);
    await askAsync("2", "Example Chat");
    now += 500;
    endMouse(before);
    const isNew: boolean = button("Open") !== before;

    expect([isNew, before.isConnected, view.appAnswers]).toEqual([true, false, []]);
  });

  it("takes a press on the question it was on, when another one took its place before the window drew it", async () => {
    await askAsync("1");
    now += 500;
    startMouse(button("Open"));
    view.emitOther(WebViewEventKind.AppLinkRequested, { id: "2", origin: "https://meet.example.com", scheme: "example-chat", app: "Example Chat" });
    endMouse(button("Open"));
    await drawAsync();

    expect([view.appAnswers, shown()[0]]).toEqual([[], "meet.example.com wants to open the app Example Chat."]);
  });

  it("opens nothing for the repeats of a held key, and once for its own press", async () => {
    await askAsync("1");
    now += 500;
    pressEnter(button("Open"), true);
    const held: readonly string[] = [...view.appAnswers];
    pressEnter(button("Open"), false);

    expect([held, view.appAnswers]).toEqual([[], ["1 opened"]]);
  });

  it("lets the focus go when its question ends or another takes its place, and only when it has it", async () => {
    await askAsync("1");
    await askAsync("2");
    const without: number = leaves;
    button("Open").focus();
    await askAsync("3");
    const replaced: number = leaves;
    button("Cancel").focus();
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "3" });
    await fixture.whenStable();

    expect([without, replaced, leaves]).toEqual([0, 1, 2]);
  });

  it("tells of an answer that failed", async () => {
    const failures: unknown[] = [];
    fixture.componentInstance.failed.subscribe(t => failures.push(t));
    const failure: Error = new Error("Gone.");
    view.answersAppLink = () => Promise.reject(failure);
    await askAsync("1");
    now += 500;
    button("Open").click();

    await vi.waitFor(() => expect(failures).toEqual([failure]));
  });
});
