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

import { SecurityKeyNoticeComponent } from "../../../../src/app/components/security-key-notice/security-key-notice.component.ts";
import { PageSecurityKeys } from "../../../../src/app/services/page-security-keys.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { HeardObserver } from "../../../fixtures/heard-observer.fixture.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";

describe("SecurityKeyNoticeComponent", () => {
  let fixture: ComponentFixture<SecurityKeyNoticeComponent>;
  let element: HTMLElement;
  let view: FakeWebView;
  let said: string[];
  let now: number;

  async function askAsync(id: string, accounts: readonly string[] = [], frameOrigin: string | null = null): Promise<void> {
    view.emitOther(WebViewEventKind.SecurityKeyRequested, { id, origin: "https://shop.example.com", frameOrigin, accounts: accounts.map((t, i) => ({ id: `account-${i}`, name: t })) });
    await fixture.whenStable();
    await vi.waitFor(() => expect(HeardObserver.unheard).toBe(0));
    await fixture.whenStable();
  }

  function press(label: string): void {
    const button: HTMLButtonElement | undefined = [...element.querySelectorAll("button")].find(t => t.textContent?.trim() === label);
    if (Object.isUndefined(button))
      throw new Error(`The row has no ${label}.`);
    button.click();
  }

  function shown(): readonly unknown[] {
    return [element.querySelector(".nol-browser-security-key-message")?.textContent?.trim(), [...element.querySelectorAll("button")].map(t => t.textContent?.trim())];
  }

  function textStart(shownIn: Element | null): number {
    if (Object.isNull(shownIn))
      throw new Error("The row has no such text.");
    const text: Range = document.createRange();
    text.selectNodeContents(shownIn);
    return text.getBoundingClientRect().left;
  }

  beforeEach(async () => {
    now = 1000;
    const isInFront: WritableSignal<boolean> = signal(true);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.shown, useValue: isInFront }, { provide: WindowPartTokens.windowInFront, useValue: isInFront }] });
    vi.stubGlobal("IntersectionObserver", HeardObserver);
    vi.spyOn(performance, "now").mockImplementation(() => now);
    said = [];
    vi.spyOn(TestBed.inject(Announcer), "announce").mockImplementation((message: string, _politeness?: AnnouncementPoliteness) => void said.push(message));
    view = new FakeWebViews().open("links");
    fixture = TestBed.createComponent(SecurityKeyNoticeComponent);
    fixture.componentRef.setInput("keys", PageSecurityKeys.of(new PaneController(view)));
    element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    element.remove();
  });

  it("names the site that waits for the key, the frame's own site too, says it once, and lists the key's accounts", async () => {
    const rows: (readonly unknown[])[] = [shown()];
    await askAsync("1");
    rows.push(shown());
    await askAsync("1", ["ada@example.com", " "]);
    rows.push(shown());
    view.emitOther(WebViewEventKind.SecurityKeySettled, { id: "1" });
    await askAsync("2", [], "https://bank.example.org");
    rows.push(shown());

    expect(rows).toEqual([
      [undefined, []],
      ["shop.example.com asks for your security key. Plug it in and touch it.", ["Cancel"]],
      ["shop.example.com asks which account on your security key to use.", ["Cancel", "ada@example.com", "Account 2, without a name"]],
      ["bank.example.org, on shop.example.com, asks for your security key. Plug it in and touch it.", ["Cancel"]]
    ]);
    expect(said).toEqual(rows.slice(1).map(t => t[0]));
  });

  it("draws its key in the kit's icon color", async () => {
    await askAsync("1");
    const icons: readonly HTMLElement[] = [...element.querySelectorAll<HTMLElement>(".nol-browser-security-key-glyph")];

    expect(icons).toHaveLength(1);
    await IconColorFixture.expectKitColorAsync(...icons);
    IconColorFixture.expectKitSize(...icons);
  });

  it("starts the accounts' names where the sentence above them starts", async () => {
    element.style.setProperty("--nol-button-padding", "12px");
    await askAsync("1", ["ada@example.com", "orders@example.com"]);
    const sentence: number = textStart(element.querySelector(".nol-browser-security-key-message"));

    expect([...element.querySelectorAll(".nol-browser-security-key-account .nol-button-label")].map(t => Math.round(textStart(t) - sentence))).toEqual([0, 0]);
  });

  it("takes no press until the row was in view for half a second, and starts over once the accounts come", async () => {
    await askAsync("1");
    press("Cancel");
    now += 499;
    press("Cancel");
    await askAsync("1", ["Ada", "Grace"]);
    now += 499;
    press("Grace");
    const early: readonly string[] = [...view.keyAnswers];
    now += 1;
    press("Grace");
    await askAsync("2");
    now += 500;
    press("Cancel");

    expect([early, view.keyAnswers]).toEqual([[], ["1 account-1", "2 cancelled"]]);
  });

  it("gives the focus back when the row goes, and tells of an answer that failed", async () => {
    let leaves: number = 0;
    const failures: unknown[] = [];
    fixture.componentInstance.focusLeaving.subscribe(() => leaves++);
    fixture.componentInstance.failed.subscribe(t => failures.push(t));
    const failure: Error = new Error("Gone.");
    view.answersSecurityKey = () => Promise.reject(failure);
    await askAsync("1");
    element.querySelector("button")?.focus();
    now += 500;
    press("Cancel");
    await fixture.whenStable();
    await vi.waitFor(() => expect(failures).toEqual([failure]));

    expect([leaves, shown()[0]]).toEqual([1, undefined]);
  });
});
