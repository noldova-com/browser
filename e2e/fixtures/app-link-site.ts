/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, expect } from "playwright/test";

import type { FixtureServers } from "./fixture-servers.ts";
import { SharedAgent } from "./shared-agent.ts";
import type { TestApp } from "./test-app.ts";
import { ViewPlace } from "./view-place.ts";

// A site with links of other apps, in a tab of the person's own, on a computer whose system opens only some of them. The system's part is the test's own, so no app opens.
export class AppLinkSite {
  private static readonly VIEW: string = ".nol-browser-page-view";
  private static readonly BOX: string = "position:absolute;top:0;width:95px;height:40px;left:";
  private static readonly PAGE: string = "<!doctype html><title>Meeting</title><body style=\"margin:0\">"
    + `<a href="example-meetings://room/42" style="${AppLinkSite.BOX}0">Join</a><a href="mailto:ada@example.com" style="${AppLinkSite.BOX}100px">Mail</a>`
    + `<a href="example-nothing:42" style="${AppLinkSite.BOX}200px">Nothing</a><a href="example-broken:42" style="${AppLinkSite.BOX}300px">Broken</a>`;
  private readonly app: TestApp;
  private readonly url: string;

  public static readonly JOIN: number = 20;
  public static readonly MAIL: number = 120;
  public static readonly NOTHING: number = 220;
  public static readonly BROKEN: number = 320;
  public readonly question: Locator;
  public readonly notice: Locator;

  private constructor(app: TestApp, url: string) {
    this.app = app;
    this.url = url;
    this.question = app.window.getByRole("group", { name: "meet.localhost" });
    this.notice = app.window.locator("nol-browser-request-notice").filter({ hasText: "No app opened this link." });
  }

  public static async openAsync(app: TestApp, servers: FixtureServers): Promise<AppLinkSite> {
    const server = await servers.startAsync("meet.localhost", { "/": AppLinkSite.PAGE });
    await app.application.evaluate(({ app: system, shell }): void => {
      const opened: string[] = [];
      shell.openedLinks = opened;
      const nameOf = (address: string): string => address.startsWith("example-meetings:") ? "Example Meetings" : address.startsWith("mailto:") ? "Example Mail" : address.startsWith("example-broken:") ? "Example Broken" : "";
      system.getApplicationNameForProtocol = nameOf;
      system.getApplicationInfoForProtocol = (address: string) => nameOf(address).length > 0
        ? Promise.resolve({ name: nameOf(address), path: "/example/app" }) : Promise.reject(new Error("No app."));
      shell.openExternal = (address: string) => {
        if (address.startsWith("example-broken:"))
          return Promise.reject(new Error("The app didn't start."));
        opened.push(address);
        return Promise.resolve();
      };
    });
    await app.allowLocalSitesAsync([server.origin]);
    await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: SharedAgent.NAME });
    await expect.poll(() => app.viewPages.runAsync("String(performance.getEntriesByName(\"first-contentful-paint\").length > 0)").catch(() => "none"),
      { message: "The page never painted." }).toBe("true");
    return new AppLinkSite(app, server.url("/"));
  }

  public async pressAsync(left: number): Promise<void> {
    await ViewPlace.settleAsync(this.app, this.url);
    const box = await this.app.window.locator(AppLinkSite.VIEW).filter({ visible: true }).boundingBox();
    if (Object.isNull(box))
      throw new Error("The page's view has no box.");
    await this.app.window.mouse.click(box.x + left, box.y + 20);
  }

  // As a page does that tries its app again by itself.
  public async retryAsync(): Promise<void> {
    await this.app.viewPages.runAsync("location.href = \"example-meetings://room/42\"; \"tried\"");
  }

  public openedAsync(): Promise<readonly string[]> {
    return this.app.application.evaluate(({ shell }): readonly string[] => shell.openedLinks);
  }

  public async expectPageAsync(): Promise<void> {
    await expect(this.app.window.locator("nol-browser-page-state"), "Something took the page's place.").toHaveCount(0);
    expect(await this.app.viewPages.runAsync("document.title")).toBe("Meeting");
  }
}
