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

interface IKeyDebugger {
  sendCommand(method: string, parameters?: object): Promise<unknown>;
}

interface IKeyView {
  readonly debugger: IKeyDebugger;
  getType(): string;
}

// A site that signs the person in with a security key, for which the engine has a made-up one, in a tab of the person's own.
export class KeySite {
  private static readonly TITLE: string = "Shop";
  private static readonly PAGE: string = `<!doctype html><title>${KeySite.TITLE}</title><h1>Sign in</h1><script>window.got = "waits";</script>`;
  private static readonly ASK: string = "got = \"waits\"; navigator.credentials.get({ publicKey: { challenge: new Uint8Array(32), timeout: 600000, userVerification: \"discouraged\" } })"
    + ".then(t => { got = new TextDecoder().decode(t.response.userHandle); }, t => { got = t.name; }); \"asked\"";
  private readonly app: TestApp;

  public readonly notice: Locator;

  private constructor(app: TestApp) {
    this.app = app;
    this.notice = app.window.getByRole("group", { name: "shop.localhost" });
  }

  // Whether the person touches the key each time a page waits for it.
  public static async openAsync(app: TestApp, servers: FixtureServers, isTouched: boolean): Promise<KeySite> {
    const server = await servers.startAsync("shop.localhost", { "/": KeySite.PAGE });
    await app.allowLocalSitesAsync([server.origin]);
    await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: SharedAgent.NAME });
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The site didn't open." }).toEqual([KeySite.TITLE]);
    await expect.poll(() => app.viewPages.runAsync("String(performance.getEntriesByName(\"first-contentful-paint\").length > 0)"), { message: "The page never painted." }).toBe("true");
    const site = new KeySite(app);
    await site.plugInAsync(isTouched);
    return site;
  }

  public async askAsync(): Promise<void> {
    await this.app.viewPages.runAsync(KeySite.ASK);
  }

  public async saveAccountAsync(name: string): Promise<void> {
    expect(await this.app.viewPages.runAsync(`navigator.credentials.create({ publicKey: { challenge: new Uint8Array(32), rp: { name: "Shop" },
      user: { id: new TextEncoder().encode("${name}"), name: "${name}", displayName: "${name}" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { residentKey: "required", userVerification: "discouraged" } } }).then(() => "saved", t => t.name)`), `The key didn't keep ${name}.`).toBe("saved");
  }

  public async expectGotAsync(got: string): Promise<void> {
    await expect.poll(() => this.app.viewPages.runAsync("got"), { message: "The page got something else." }).toBe(got);
  }

  private async plugInAsync(isTouched: boolean): Promise<void> {
    await this.app.application.evaluate(async ({ webContents }, touches: boolean): Promise<void> => {
      const view: IKeyView | undefined = webContents.getAllWebContents().find((t: IKeyView) => t.getType() === "webview");
      await view?.debugger.sendCommand("WebAuthn.enable");
      await view?.debugger.sendCommand("WebAuthn.addVirtualAuthenticator",
        { options: { protocol: "ctap2", transport: "usb", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: touches } });
    }, isTouched);
  }
}
