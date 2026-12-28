/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JSHandle, TestInfo } from "playwright/test";

import type { TestApp } from "./test-app.ts";

interface IKeyEvent {
  readonly payload?: string;
}

interface IKeyAccounts {
  readonly accounts: readonly unknown[];
}

interface IKeyMessages {
  on(event: "message", listener: (event: unknown, method: string, data: IKeyEvent) => void): void;
}

interface IKeySession {
  prependListener(event: "select-webauthn-account", listener: (event: unknown, data: IKeyAccounts) => void): void;
}

interface IKeyContents {
  readonly debugger: IKeyMessages;
  readonly session: IKeySession;
  getType(): string;
}

// Each process keeps its own times until the test ends, so observing a request adds no round trip to the choice.
export class KeyTrace {
  private readonly engine: JSHandle<string[]>;
  private readonly notices: JSHandle<string[]>;

  private constructor(engine: JSHandle<string[]>, notices: JSHandle<string[]>) {
    this.engine = engine;
    this.notices = notices;
  }

  public static async startAsync(app: TestApp): Promise<KeyTrace> {
    const engine = await app.application.evaluateHandle(({ webContents }) => {
      const view: IKeyContents | undefined = webContents.getAllWebContents().find((t: IKeyContents) => t.getType() === "webview");
      if (view === undefined)
        throw new Error("The shop has no view.");
      const events: string[] = [];
      const note = (text: string): void => { events.push(`${Date.now()} ${text}`); };
      view.debugger.on("message", (_event, method, data) => {
        if (method === "Runtime.bindingCalled") {
          if (data.payload?.startsWith("KeyAsked,"))
            note("Request started");
          else if (data.payload === "KeyEnded")
            note("Request ended");
        }
        else if (method === "WebAuthn.credentialAsserted")
          note("Key answered");
      });
      view.session.prependListener("select-webauthn-account", (_event, data) => note(`Accounts offered: ${data.accounts.length}`));
      return events;
    });
    const notices = await app.window.evaluateHandle(() => {
      const events: string[] = [];
      let previous = "Notice gone";
      new MutationObserver(() => {
        const group = document.querySelector("nol-browser-security-key-notice [role=group]");
        const current = group === null ? "Notice gone" : group.querySelector("ul") === null ? "Touch requested" : "Chooser shown";
        if (current !== previous) {
          events.push(`${Date.now()} ${current}`);
          previous = current;
        }
      }).observe(document.body, { childList: true, subtree: true });
      return events;
    });
    return new KeyTrace(engine, notices);
  }

  public async attachAsync(app: TestApp, info: TestInfo): Promise<void> {
    const engine = await this.engine.jsonValue().catch(() => ["Engine unavailable"]);
    const notices = await this.notices.jsonValue().catch(() => ["Window unavailable"]);
    const page = await app.viewPages.runAsync(`["waits", "NotAllowedError", "AbortError", "InvalidStateError", "SecurityError"].includes(window.got)
      ? window.got : ["Ada", "Grace"].includes(window.got) ? "Account received" : "Other result"`).catch(() => "Unavailable");
    const body = ["Engine (ms)", ...engine, "Notices (ms)", ...notices, `Page: ${page}`].join("\n");
    await info.attach("key-events.log", { body, contentType: "text/plain" });
  }
}
