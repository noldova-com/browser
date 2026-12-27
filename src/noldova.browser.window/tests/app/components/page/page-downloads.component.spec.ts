/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ErrorHandler, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { WebViewDownloadState } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageComponent } from "../../../../src/app/components/page/page.component.ts";
import { LinkRefusedException } from "../../../../src/app/exceptions/link-refused.exception.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { DownloadValues } from "../../../fixtures/download-values.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PageComponent],
  template: `<div style="width: 40rem; height: 30rem"><nol-browser-page [instance]="instance()" /></div>`
})
class HostComponent {
  public readonly instance: WritableSignal<string> = signal("");
}

describe("PageComponent for a failed download", () => {
  const PAGE: string = "https://docs.example.com/";
  let context: WindowContext;
  let errors: unknown[];
  let typed: JsonValue;

  beforeEach(async () => {
    errors = [];
    typed = { kind: "Allowed", origin: "https://docs.example.com" };
    context = new WindowContext();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve(typed) : declared(method, parameters);
    const pages: Pages = new Pages(context);
    AppearanceFixture.apply();
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowPartTokens.context, useValue: context },
        { provide: WindowPartTokens.shown, useValue: signal(true) },
        { provide: WindowPartTokens.windowInFront, useValue: signal(true) },
        { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } }
      ]
    });
    const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
    fixture.componentInstance.instance.set(pages.open("links", PAGE));
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(document.querySelector<HTMLInputElement>("input.nol-browser-toolbar-field")?.value).toBe(PAGE));
    context.webViews.raiseDownload(DownloadValues.of(WebViewDownloadState.Failed, "download-1", "report.pdf", context.views.views.at(-1)?.id));
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>(".nol-browser-toolbar-downloads button")?.click();
    await fixture.whenStable();
  });

  afterEach(() => AppearanceFixture.reset());

  function openAgain(): void {
    document.querySelector<HTMLButtonElement>("nol-browser-downloads .actions button")?.click();
  }

  it("opens the page it came from again in a new tab", async () => {
    const before: number = context.opened.length;

    openAgain();

    await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
    expect(errors).toEqual([]);
  });

  it("reports a page that may no longer open", async () => {
    const before: number = context.opened.length;
    typed = { kind: "Refused", reason: "Local" };

    openAgain();

    await vi.waitFor(() => expect(errors).toEqual([expect.any(LinkRefusedException)]));
    expect(context.opened).toHaveLength(before);
  });
});
