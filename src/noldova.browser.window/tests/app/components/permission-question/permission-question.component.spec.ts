/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeDetectorRef, Component, InjectionToken, type WritableSignal, inject, input, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { WebViewEventKind } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { type AnnouncementPoliteness, Announcer } from "@noldova/ui.components.angular";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PermissionQuestionComponent } from "../../../../src/app/components/permission-question/permission-question.component.ts";
import { PagePermissions } from "../../../../src/app/services/page-permissions.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { HeardObserver } from "../../../fixtures/heard-observer.fixture.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";

// The tab the row is in, whose change detection rests while it is hidden, as Noldova Desktop does it.
@Component({ imports: [PermissionQuestionComponent], template: "<nol-browser-permission-question [permissions]=\"permissions()\" />" })
class TabComponent {
  public static readonly shown: InjectionToken<WritableSignal<boolean>> = new InjectionToken<WritableSignal<boolean>>("Whether the tab is shown");

  private readonly changes: ChangeDetectorRef = inject(ChangeDetectorRef);
  private readonly isShown: WritableSignal<boolean> = inject(TabComponent.shown);

  public readonly permissions = input.required<PagePermissions>();

  public hide(): void {
    this.isShown.set(false);
    this.changes.detach();
  }

  public show(): void {
    this.changes.reattach();
    this.isShown.set(true);
  }
}

describe("PermissionQuestionComponent", () => {
  let fixture: ComponentFixture<TabComponent>;
  let question: PermissionQuestionComponent;
  let element: HTMLElement;
  let view: FakeWebView;
  let said: string[];
  let now: number;
  let isWindowInFront: WritableSignal<boolean>;

  async function askAsync(id: string, permissions: readonly string[], canRemember: boolean = true, origin: string = "https://photos.example.com"): Promise<void> {
    view.emitOther(WebViewEventKind.PermissionRequested, { id, origin, permissions: [...permissions], fromPress: true, canRemember });
    await fixture.whenStable();
    await seenAsync();
  }

  // The browser tells of what is in view with its next frame.
  async function seenAsync(): Promise<void> {
    await vi.waitFor(() => expect(HeardObserver.unheard).toBe(0));
    await fixture.whenStable();
  }

  function showTab(isShown: boolean): void {
    if (isShown)
      fixture.componentInstance.show();
    else
      fixture.componentInstance.hide();
  }

  function press(label: string): void {
    const button: HTMLButtonElement | undefined = [...element.querySelectorAll("button")].find(t => (t.getAttribute("aria-label") ?? t.textContent)?.trim() === label);
    if (Object.isUndefined(button))
      throw new Error(`The row has no ${label}.`);
    button.click();
  }

  function shown(): readonly unknown[] {
    return [
      element.querySelector(".nol-browser-permission-question-glyph")?.textContent?.trim(),
      element.querySelector(".nol-browser-permission-question-message")?.textContent?.trim(),
      [...element.querySelectorAll("button")].map(t => (t.getAttribute("aria-label") ?? t.textContent)?.trim())
    ];
  }

  beforeEach(async () => {
    now = 1000;
    const isShown: WritableSignal<boolean> = signal(true);
    isWindowInFront = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowPartTokens.shown, useValue: isShown },
        { provide: WindowPartTokens.windowInFront, useValue: isWindowInFront },
        { provide: TabComponent.shown, useValue: isShown }
      ]
    });
    vi.stubGlobal("IntersectionObserver", HeardObserver);
    vi.spyOn(performance, "now").mockImplementation(() => now);
    said = [];
    vi.spyOn(TestBed.inject(Announcer), "announce").mockImplementation((message: string, _politeness?: AnnouncementPoliteness) => void said.push(message));
    view = new FakeWebViews().open("links");
    fixture = TestBed.createComponent(TabComponent);
    fixture.componentRef.setInput("permissions", PagePermissions.of(new PaneController(view)));
    element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    await fixture.whenStable();
    question = fixture.debugElement.query(By.directive(PermissionQuestionComponent)).componentInstance as PermissionQuestionComponent;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    element.remove();
  });

  it("names the site and what it wants, says it once, and offers what counts", async () => {
    const rows: (readonly unknown[])[] = [shown()];
    for (const [id, permissions, canRemember] of [["1", ["Camera", "Microphone"], true], ["2", ["Microphone"], true], ["3", ["ClipboardRead"], false]] as const) {
      await askAsync(id, permissions, canRemember);
      rows.push(shown());
      view.emitOther(WebViewEventKind.PermissionSettled, { id });
      await fixture.whenStable();
    }

    expect(rows).toEqual([
      [undefined, undefined, []],
      ["videocam", "photos.example.com wants to use your camera and microphone.", ["Block", "Allow once", "Allow", "Cancel"]],
      ["mic", "photos.example.com wants to use your microphone.", ["Block", "Allow once", "Allow", "Cancel"]],
      ["content_paste", "photos.example.com wants to read what you copied.", ["Block", "Allow once", "Cancel"]]
    ]);
    expect(said).toEqual(rows.slice(1).map(t => t[1]));
  });

  it("draws what the site asks for in the kit's icon color", async () => {
    await askAsync("1", ["Camera"]);
    const icons: readonly HTMLElement[] = [...element.querySelectorAll<HTMLElement>(".nol-browser-permission-question-glyph")];

    expect(icons).toHaveLength(1);
    await IconColorFixture.expectKitColorAsync(...icons);
    IconColorFixture.expectKitSize(...icons);
  });

  it("takes no press until the row was in view for half a second, and starts over for the next question", async () => {
    await askAsync("1", ["Camera"]);
    press("Allow");
    now += 499;
    press("Allow");
    const early: readonly string[] = [...view.answers];
    await askAsync("2", ["Microphone"]);
    now += 1;
    press("Allow");
    await fixture.whenStable();
    await seenAsync();
    press("Block");
    now += 500;
    press("Block");

    expect([early, view.answers]).toEqual([[], ["1 Allow", "2 Block"]]);
  });

  it("takes no press from a row that went out of view until it has been back for half a second", async () => {
    await askAsync("1", ["Camera"]);
    now += 500;
    for (const display of ["none", ""]) {
      const { times } = HeardObserver;
      element.style.display = display;
      await vi.waitFor(() => expect(HeardObserver.times).toBeGreaterThan(times));
      await fixture.whenStable();
      press("Allow");
      now += 499;
      press("Allow");
    }
    const early: readonly string[] = [...view.answers];
    now += 1;
    press("Allow");

    expect([early, view.answers]).toEqual([[], ["1 Allow"]]);
  });

  it.each(["tab", "window"])("takes no press until half a second after its %s is in front again", async place => {
    const show = (isShown: boolean): void => place === "tab" ? showTab(isShown) : isWindowInFront.set(isShown);
    await askAsync("1", ["Camera"]);
    now += 500;
    for (const state of [false, true]) {
      show(state);
      press("Allow");
      await fixture.whenStable();
      press("Allow");
      now += 499;
      press("Allow");
    }
    const early: readonly string[] = [...view.answers];
    now += 1;
    press("Allow");

    expect([early, view.answers]).toEqual([[], ["1 Allow"]]);
  });

  it("takes no press while its window isn't in front", async () => {
    isWindowInFront.set(false);
    await askAsync("1", ["Camera"]);
    now += 5000;
    press("Allow");

    expect(view.answers).toEqual([]);
  });

  it("gives each button's own answer", async () => {
    for (const [id, label] of [["1", "Allow"], ["2", "Allow once"], ["3", "Block"], ["4", "Cancel"]] as const) {
      await askAsync(id, ["Camera"]);
      now += 500;
      press(label);
      await fixture.whenStable();
    }

    expect(view.answers).toEqual(["1 Allow", "2 AllowOnce", "3 Block", "4 Dismiss"]);
  });

  it("gives the focus back when the row goes, and tells of an answer that failed", async () => {
    let leaves: number = 0;
    const failures: unknown[] = [];
    question.focusLeaving.subscribe(() => leaves++);
    question.failed.subscribe(t => failures.push(t));
    const failure: Error = new Error("Gone.");
    view.answersPermission = () => Promise.reject(failure);
    await askAsync("1", ["Camera"]);
    element.querySelector("button")?.focus();
    now += 500;
    press("Block");
    await fixture.whenStable();
    await vi.waitFor(() => expect(failures).toEqual([failure]));

    expect([leaves, shown()[1]]).toEqual([1, undefined]);
  });
});
