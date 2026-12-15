/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState } from "@noldova/browser.protocol";
import { type WebViewPrivacy, WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { ModuleDeactivatedException, WebViewFailureException } from "@noldova/desktop.runtime";
import { describe, expect, it } from "vitest";

import { TrackingProtection } from "../../src/services/tracking-protection.ts";
import { BrowserContext, writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

const OFF: unknown = { thirdPartyCookies: "Allow", referrer: "Default", hyperlinkAuditing: true, globalPrivacyControl: false, exemptSites: [] };

function on(...exemptSites: readonly string[]): unknown {
  return { thirdPartyCookies: "Block", referrer: "OriginAcrossOrigins", hyperlinkAuditing: false, globalPrivacyControl: true, exemptSites };
}

class Bench {
  public readonly views: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
  public readonly context: BrowserContext = new BrowserContext(this.views);
  public readonly protection: TrackingProtection;

  public constructor() {
    this.views.instances.set("view-1", "one");
    this.views.profileKeys.set("view-1", "first");
    this.protection = new TrackingProtection(this.context.webViews, this.context.settings, this.context.log);
  }

  public get given(): readonly unknown[] {
    return this.views.webViews.callsOf("setPrivacyAsync").map(([key, privacy]) => [key, (privacy as WebViewPrivacy).toJson()]);
  }

  public change(name: string, value: string | boolean): void {
    this.context.settingValues.set(name, value);
    this.protection.readSettings();
  }
}

describe("TrackingProtection", () => {
  it("gives each workspace its privacy once, and every one again when a setting changes", async () => {
    const bench: Bench = new Bench();
    await Promise.all([bench.protection.applyAsync("first"), bench.protection.applyAsync("first"), bench.protection.applyAsync("second")]);
    bench.change("browser.trackingSites", "shop.example");
    bench.change("browser.stopTracking", false);
    await bench.protection.applyAsync("second");

    expect(bench.given).toEqual([["first", on()], ["second", on()], ["first", on("shop.example")], ["second", on("shop.example")], ["first", OFF], ["second", OFF]]);
    expect(writtenTo(bench.context.log)).toEqual([]);
  });

  it("says whether tracking is stopped on a page: not while Settings turns it off, and not on a site left out or its subdomains", () => {
    const bench: Bench = new Bench();
    bench.change("browser.trackingSites", "shop.example");
    const states: readonly BlockingState[] = ["https://news.example/", "https://shop.example/a", "https://www.shop.example/"].map(t => bench.protection.stateOf(t));
    bench.change("browser.stopTracking", false);

    expect([states, bench.protection.stateOf("https://shop.example/")]).toEqual([[BlockingState.On, BlockingState.SiteOff, BlockingState.SiteOff], BlockingState.Off]);
  });

  it("leaves out what Noldova Desktop takes as no site, so such a page is never said to be left out", async () => {
    const bench: Bench = new Bench();
    bench.change("browser.trackingSites", "[::1], shop.example");
    await bench.protection.applyAsync("first");

    expect([bench.given, bench.protection.stateOf("http://[::1]/")]).toEqual([[["first", on("shop.example")]], BlockingState.On]);
  });

  it("is ready for a page once its workspace has what Settings says now, and for no page at once", async () => {
    const bench: Bench = new Bench();
    const giving: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    bench.views.webViews.answer("setPrivacyAsync", () => giving.promise);
    const steps: string[] = [];

    const ready: Promise<void> = bench.protection.readyAsync("one").then(() => void steps.push("ready"));
    await bench.protection.readyAsync("none");
    steps.push("given");
    giving.resolve();
    await ready;

    expect([steps, bench.given]).toEqual([["given", "ready"], [["first", on()]]]);
  });

  it("logs a workspace that didn't take its privacy, lets its page load, and gives it again next time", async () => {
    const bench: Bench = new Bench();
    const failures: Error[] = [new WebViewFailureException(new WebViewFailure(WebViewFailureKind.NotAllowed)), new ModuleDeactivatedException("browser")];
    bench.views.webViews.answer("setPrivacyAsync", () => {
      const failure: Error | undefined = failures.shift();
      return Object.isUndefined(failure) ? Promise.resolve() : Promise.reject(failure);
    });
    for (let turn: number = 0; turn < 4; turn++)
      await bench.protection.readyAsync("one");

    expect([bench.given.length, writtenTo(bench.context.log)])
      .toEqual([3, Array.from({ length: 2 }, () => expect.stringMatching(/^Cross-site tracking isn't stopped as Settings says on the pages of the workspace first: /u))]);
  });

  it("keeps the newer choice when an older one fails late, and passes on a failure that isn't the main process's", async () => {
    const bench: Bench = new Bench();
    const older: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    bench.views.webViews.answer("setPrivacyAsync", () => bench.given.length === 1 ? older.promise : Promise.resolve());
    const first: Promise<void> = bench.protection.applyAsync("first");
    bench.change("browser.stopTracking", false);
    older.reject(new RangeError("a bug"));
    await expect(first).rejects.toBeInstanceOf(RangeError);
    await bench.protection.applyAsync("first");

    expect(bench.given).toEqual([["first", on()], ["first", OFF]]);
  });
});
