/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { BlockedHost, BlockingState, PageBlocking } from "@noldova/browser.protocol";
import { WebViewPermission, WebViewPermissionSetting } from "@noldova/desktop.protocol";
import { SelectComponent } from "@noldova/ui.components.angular";
import { beforeEach, describe, expect, it } from "vitest";

import { SiteDetailsComponent } from "../../../../src/app/components/site-details/site-details.component.ts";
import { SiteDetail } from "../../../../src/app/models/site-detail.ts";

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

    expect(await showAsync("https://www.news.example/a", new PageBlocking("page", BlockingState.On, 1207, hosts, BlockingState.Off, false))).toEqual(["news.example", "1,207 requests blocked on this page", true]);
    expect([element.textContent?.includes("HTTPS address"), element.textContent?.includes("ads.example (1,200), b.example (4), c.example (2) and more")]).toEqual([true, true]);
    expect([...element.querySelectorAll(".note")].at(-1)?.textContent).toBe("Changing these settings can reload this site's open pages. Unsaved text there is lost.");
  });

  it("says when blocking is off on the site, when there are no lists yet, and nothing blocked before the runtime part answers", async () => {
    expect(await showAsync("http://news.example/", new PageBlocking("page", BlockingState.SiteOff, 0, [], BlockingState.Off, false))).toEqual(["news.example", "Ads and trackers aren't blocked on this site", false]);
    expect(element.textContent).toContain("HTTP address");
    expect(await showAsync("http://news.example/", new PageBlocking("page", BlockingState.NoLists, 0, [], BlockingState.Off, false)))
      .toEqual(["news.example", "Nothing is blocked until the filter lists are downloaded", true]);
    expect(await showAsync("http://news.example/", null)).toEqual(["news.example", "No requests blocked on this page", true]);
  });

  function switches(): readonly unknown[] {
    return [...element.querySelectorAll("nol-switch")].map(t => [t.querySelector("input")?.getAttribute("aria-label"), t.querySelector("input")?.checked]);
  }

  it("says whether cross-site tracking is stopped on the site, what that means there, and asks to turn it with a switch of its own", async () => {
    const turned: boolean[] = [];
    fixture.componentInstance.trackingTurned.subscribe(t => turned.push(t));

    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.SiteOff, 0, [], BlockingState.On, false));
    const stopped: readonly unknown[] = [switches(), element.textContent?.includes("Other sites' cookies are blocked here. If you can't sign in, or part of the page doesn't work, turn this off.")];
    element.querySelector<HTMLInputElement>(".tracking input")?.click();
    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.On, 0, [], BlockingState.SiteOff, false));

    expect([stopped, turned]).toEqual([[[["Block ads and trackers", false], ["Stop cross-site tracking", true]], true], [false]]);
    expect([switches(), element.textContent?.includes("Other sites can use their cookies here, and see which page you're on.")])
      .toEqual([[["Block ads and trackers", true], ["Stop cross-site tracking", false]], true]);
  });

  it("leaves out what Settings turns off everywhere", async () => {
    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.Off, 0, [], BlockingState.On, false));
    const tracking: readonly unknown[] = switches();
    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.On, 0, [], BlockingState.Off, false));

    expect([tracking, switches()]).toEqual([[["Stop cross-site tracking", true]], [["Block ads and trackers", true]]]);
  });

  it.each([
    ["On", "This page may have loaded without this. Reload it to be sure other sites' cookies are blocked here."],
    ["SiteOff", "This page may have loaded with this still on. Reload it to turn it off here."]
  ] as const)("keeps the switch on the choice %s and says what isn't in force yet on the page: %s", async (tracking, detail) => {
    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.Off, 0, [], tracking, true));

    expect([switches(), element.querySelector(".tracking .detail")?.textContent]).toEqual([[["Stop cross-site tracking", tracking === "On"]], detail]);
  });

  it("still says what a page has after Settings turned the protection off everywhere, with no switch, until the page loads again", async () => {
    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.Off, 0, [], BlockingState.Off, true));
    const before: readonly unknown[] = [switches(), element.querySelector(".tracking .detail")?.textContent];
    await showAsync("https://news.example/", new PageBlocking("page", BlockingState.Off, 0, [], BlockingState.Off, false));

    expect([before, element.querySelector(".tracking")]).toEqual([[[], "This page may have loaded with this still on. Reload it to turn it off here."], null]);
  });

  it.each(["https://news.example./", "https://log_in.news.example/"])("can't turn the protection off for %s, which Noldova Desktop takes as no site, and says so", async url => {
    const turned: boolean[] = [];
    fixture.componentInstance.trackingTurned.subscribe(t => turned.push(t));
    await showAsync(url, new PageBlocking("page", BlockingState.Off, 0, [], BlockingState.On, false));
    element.querySelector<HTMLInputElement>(".tracking input")?.click();

    expect([element.querySelector(".tracking input")?.getAttribute("aria-disabled"), turned, element.querySelector(".tracking .detail")?.textContent])
      .toEqual(["true", [], "Other sites' cookies are blocked here. This can't be turned off for an address written like this one."]);
  });

  function selects(): readonly SelectComponent[] {
    return fixture.debugElement.queryAll(By.directive(SelectComponent)).map(t => t.componentInstance as SelectComponent);
  }

  function rows(): readonly unknown[] {
    return selects().map(t => [t.label(), t.value(), t.disabled()]);
  }

  it("shows what the person chose for each thing a page may use, and keeps a new choice", async () => {
    let kept: readonly SiteDetail[] = [new SiteDetail("https://news.example", WebViewPermission.Camera, WebViewPermissionSetting.Ask), new SiteDetail("https://news.example", WebViewPermission.Microphone, WebViewPermissionSetting.Block)];
    fixture.componentRef.setInput("readPermissions", () => Promise.resolve(kept));
    fixture.componentRef.setInput("choosePermission", (detail: SiteDetail) => {
      kept = kept.map(t => t.permission === detail.permission ? detail : t);
      return Promise.resolve();
    });
    await showAsync("https://news.example/", null);
    fixture.detectChanges();
    const before: readonly unknown[] = rows();

    selects()[0]?.valueChange.emit("Unknown");
    selects()[0]?.valueChange.emit(WebViewPermissionSetting.Allow);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(before).toEqual([["Camera", "Ask", false], ["Microphone", "Block", false]]);
    expect(rows()).toEqual([["Camera", "Allow", false], ["Microphone", "Block", false]]);
    expect(element.textContent).not.toContain("“Allow” counts only");
  });

  it("changes nothing while an agent acts in the tab, and says when an earlier Allow doesn't count there", async () => {
    fixture.componentRef.setInput("readPermissions", () => Promise.resolve([new SiteDetail("https://news.example", WebViewPermission.ClipboardRead, WebViewPermissionSetting.Allow)]));
    fixture.componentRef.setInput("isHeld", true);
    fixture.componentRef.setInput("keepsAsking", true);

    await showAsync("https://news.example/", null);
    fixture.detectChanges();

    expect(rows()).toEqual([["Read what you copied", "Allow", true]]);
    expect(element.textContent).toContain("“Allow” counts only in a page you open from the address field.");
  });

  it("shows no row for a page that can't ask, nor what an earlier page's site has", async () => {
    let answer: (details: readonly SiteDetail[]) => void = () => undefined;
    fixture.componentRef.setInput("keepsAsking", true);
    fixture.componentRef.setInput("readPermissions", () => new Promise<readonly SiteDetail[]>(resolve => {
      answer = resolve;
    }));
    fixture.componentRef.setInput("url", "https://news.example/");
    fixture.componentRef.setInput("blocking", null);
    fixture.detectChanges();
    const answerEarlier: (details: readonly SiteDetail[]) => void = answer;
    fixture.componentRef.setInput("url", "http://news.example/");
    fixture.detectChanges();

    answer([]);
    answerEarlier([new SiteDetail("https://news.example", WebViewPermission.Camera, WebViewPermissionSetting.Allow)]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(rows()).toEqual([]);
    expect(element.textContent).not.toContain("“Allow” counts only");
  });

  it("shows an earlier site's rows no more while the next site's are read, and keeps them on the same site", async () => {
    fixture.componentRef.setInput("readPermissions", () => Promise.resolve([new SiteDetail("https://news.example", WebViewPermission.Camera, WebViewPermissionSetting.Allow)]));
    await showAsync("https://news.example/", null);
    fixture.detectChanges();
    fixture.componentRef.setInput("readPermissions", () => new Promise<readonly SiteDetail[]>(() => undefined));
    fixture.componentRef.setInput("url", "https://news.example/a");
    fixture.detectChanges();
    const same: readonly unknown[] = rows();

    fixture.componentRef.setInput("url", "https://other.example/");
    fixture.detectChanges();

    expect([same, rows()]).toEqual([[["Camera", "Allow", false]], []]);
  });

  it("has no rows, and nothing to keep, where nobody gives it any", async () => {
    await showAsync("https://news.example/", null);
    fixture.detectChanges();

    expect(rows()).toEqual([]);
    await expect(fixture.componentInstance.choosePermission()(new SiteDetail("https://news.example", WebViewPermission.Camera, WebViewPermissionSetting.Block))).resolves.toBeUndefined();
  });

  it("tells of choices that can't be read or kept", async () => {
    const failures: unknown[] = [];
    const unread: Error = new Error("The choices can't be read.");
    const unkept: Error = new Error("The choice can't be kept.");
    fixture.componentInstance.failed.subscribe(t => failures.push(t));
    fixture.componentRef.setInput("choosePermission", () => Promise.reject(unkept));
    fixture.componentRef.setInput("readPermissions", () => Promise.resolve([new SiteDetail("https://news.example", WebViewPermission.Camera, WebViewPermissionSetting.Ask)]));
    await showAsync("https://news.example/", null);
    fixture.detectChanges();

    selects()[0]?.valueChange.emit(WebViewPermissionSetting.Block);
    await fixture.whenStable();
    fixture.componentRef.setInput("readPermissions", () => Promise.reject(unread));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(failures).toEqual([unkept, unread]);
  });
});
