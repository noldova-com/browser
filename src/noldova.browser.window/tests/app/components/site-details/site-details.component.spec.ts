/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BlockedHost, BlockingState, PageBlocking } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { SiteDetailsComponent } from "../../../../src/app/components/site-details/site-details.component.ts";

describe("SiteDetailsComponent", () => {
  let fixture: ComponentFixture<SiteDetailsComponent>;
  let element: HTMLElement;

  async function showAsync(url: string, blocking: PageBlocking | null): Promise<readonly unknown[]> {
    fixture.componentRef.setInput("url", url);
    fixture.componentRef.setInput("blocking", blocking);
    await fixture.whenStable();
    return [element.querySelector(".site")?.textContent, element.querySelector("[role='status']")?.textContent, element.querySelector<HTMLInputElement>("nol-switch input")?.checked];
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(SiteDetailsComponent);
    fixture.componentRef.setInput("label", "Site details");
    element = fixture.nativeElement as HTMLElement;
  });

  it("names the site, how it loads, what was blocked and from where", async () => {
    const hosts: readonly BlockedHost[] = [new BlockedHost("ads.example", 1200), new BlockedHost("b.example", 4), new BlockedHost("c.example", 2), new BlockedHost("d.example", 1)];

    expect(await showAsync("https://www.news.example/a", new PageBlocking("page", BlockingState.On, 1207, hosts))).toEqual(["news.example", "1,207 requests blocked on this page", true]);
    expect([element.textContent?.includes("HTTPS address"), element.textContent?.includes("ads.example (1,200), b.example (4), c.example (2) and more")]).toEqual([true, true]);
  });

  it("says when blocking is off on the site, when there are no lists yet, and nothing blocked before the runtime part answers", async () => {
    expect(await showAsync("http://news.example/", new PageBlocking("page", BlockingState.SiteOff, 0, []))).toEqual(["news.example", "Ads and trackers aren't blocked on this site", false]);
    expect(element.textContent).toContain("HTTP address");
    expect(await showAsync("http://news.example/", new PageBlocking("page", BlockingState.NoLists, 0, [])))
      .toEqual(["news.example", "Nothing is blocked until the filter lists are downloaded", true]);
    expect(await showAsync("http://news.example/", null)).toEqual(["news.example", "No requests blocked on this page", true]);
  });
});
