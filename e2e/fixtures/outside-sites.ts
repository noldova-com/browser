/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TestApp } from "./test-app.ts";

interface ISiteSession {
  readonly protocol: ISiteProtocol;
}

interface ISiteContents {
  getType(): string;
  readonly session: ISiteSession;
}

interface ISiteProtocol {
  handle(scheme: string, answer: (request: Request) => Response): void;
}

// Answers every https address in the app's views with a page of the test's own, titled with the address's host, so a search engine's page loads
// and no request leaves the computer. It covers the sessions of the views open now and those made later, so a test calls it before its first page.
export class OutsideSites {
  public static async serveAsync(app: TestApp): Promise<void> {
    await app.application.evaluate(({ app: electron, webContents }): void => {
      const serve = (session: ISiteSession): void => session.protocol.handle("https", request =>
        new Response(`<!doctype html><title>${new URL(request.url).host}</title><link rel="icon" href="data:,"><p>${new URL(request.url).host}</p>`,
          { headers: { "content-type": "text/html" } }));
      new Set<ISiteSession>(webContents.getAllWebContents().filter((t: ISiteContents) => t.getType() === "webview").map((t: ISiteContents) => t.session)).forEach(t => serve(t));
      electron.on("session-created", serve);
    });
  }
}
