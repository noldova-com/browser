/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PageComponent } from "../../../../src/app/components/page/page.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PageComponent],
  template: `<div style="width: 40rem; height: 30rem"><nol-browser-page [instance]="instance()" /></div>`
})
class HostComponent {
  public readonly instance: WritableSignal<string> = signal("");
}

describe("PageComponent for a search", () => {
  const RESULTS: string = "https://duckduckgo.com/?q=nova";
  let context: WindowContext;
  let pages: Pages;
  let opensTab: boolean;

  function find<T extends HTMLElement = HTMLElement>(host: ComponentFixture<HostComponent>, selector: string): T {
    const native: unknown = host.nativeElement;
    const found: T | null = native instanceof HTMLElement ? native.querySelector<T>(selector) : null;
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  async function showAsync(instance: string): Promise<ComponentFixture<HostComponent>> {
    const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
    fixture.componentInstance.instance.set(instance);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(find(fixture, "nol-browser-toolbar")).toBeDefined());
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    opensTab = false;
    context = new WindowContext();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.openSearch ? Promise.resolve({ url: RESULTS, opensTab }) : declared(method, parameters);
    pages = new Pages(context);
    AppearanceFixture.apply();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, { provide: WindowPartTokens.windowInFront, useValue: signal(true) }] });
  });

  it("searches in the tab for words the person enters, and shows the results' address", async () => {
    const fixture: ComponentFixture<HostComponent> = await showAsync(pages.open("links", null));
    const field: HTMLInputElement = find(fixture, "input.nol-browser-toolbar-field");

    await userEvent.click(field);
    await userEvent.keyboard("nova{Enter}");

    await vi.waitFor(() => expect(field.value).toBe(RESULTS));
  });

  it("gives the focus to the results' page for a search from a loaded page, also when its load is heard before Noldova Desktop's answer", async () => {
    context.views.script(RESULTS, { kind: "pending" });
    const fixture: ComponentFixture<HostComponent> = await showAsync(pages.open("links", "https://one.example/"));
    const field: HTMLInputElement = find(fixture, "input.nol-browser-toolbar-field");
    await vi.waitFor(() => expect(field.value).toBe("https://one.example/"));

    await userEvent.click(field);
    await userEvent.keyboard("nova{Enter}");

    await vi.waitFor(() => expect(document.activeElement).toBe(find(fixture, "webview")));
    expect(context.opened.length).toBe(1);
  });

  it("searches from an app's page in a new tab whose page takes the focus, and its own field goes back to its page", async () => {
    opensTab = true;
    const fixture: ComponentFixture<HostComponent> = await showAsync(pages.open("workspace-1", "https://one.example/"));
    const field: HTMLInputElement = find(fixture, "input.nol-browser-toolbar-field");
    await vi.waitFor(() => expect(field.value).toBe("https://one.example/"));

    await userEvent.click(field);
    await userEvent.keyboard("node.js{ArrowDown}{Enter}");
    await vi.waitFor(() => expect(field.value).toBe("https://one.example/"));
    expect([context.opened.length, context.opened.at(-1)?.title]).toEqual([2, RESULTS]);

    const search: ComponentFixture<HostComponent> = await showAsync(context.opened.at(-1)?.instance ?? "");
    await vi.waitFor(() => expect(document.activeElement).toBe(find(search, "webview")));
  });

  it("brings the chosen open tab forward", async () => {
    const other: ComponentFixture<HostComponent> = await showAsync(pages.open("links", "https://nova.example/"));
    await vi.waitFor(() => expect(find<HTMLInputElement>(other, "input.nol-browser-toolbar-field").value).toBe("https://nova.example/"));
    const fixture: ComponentFixture<HostComponent> = await showAsync(pages.open("links", null));

    await userEvent.click(find(fixture, "input.nol-browser-toolbar-field"));
    await userEvent.keyboard("nova{ArrowDown}{Enter}");

    await vi.waitFor(() => expect(context.opened.at(-1)?.instance).toBe(other.componentInstance.instance()));
  });
});
