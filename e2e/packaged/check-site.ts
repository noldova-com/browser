/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http";
import { setTimeout as pause } from "node:timers/promises";

import { PageReport } from "./page-report.ts";

// The check's own pages on this computer, each one big thing to press, which tell their server what happens to them.
export class CheckSite {
  public static readonly FILE_TEXT: string = "A rose by the wall.";
  private static readonly PRESSES: Readonly<Record<string, string>> = {
    started: "",
    typed: "",
    links: "href=\"/linked\" target=\"_blank\"",
    linked: "",
    signin: "href=\"#\" onclick=\"open('/account', 'account', 'width=500,height=600'); return false\"",
    account: "href=\"#\" onclick=\"opener.postMessage('Rose', location.origin); close(); return false\"",
    files: "href=\"/file\"",
    first: "href=\"/second\"",
    second: ""
  };
  private static readonly WAIT: number = 15_000;
  private static readonly PAUSE: number = 100;
  private readonly server: Server;
  private readonly fileName: string;
  private readonly reports: PageReport[];
  private readonly requests: string[];

  private constructor(fileName: string) {
    this.fileName = fileName;
    this.reports = [];
    this.requests = [];
    this.server = createServer((request, response) => this.answer(request, response));
  }

  public static async startAsync(fileName: string): Promise<CheckSite> {
    const site = new CheckSite(fileName);
    site.server.listen(0, "127.0.0.1");
    await once(site.server, "listening");
    return site;
  }

  public address(page: string): string {
    const address = this.server.address();
    if (address === null || typeof address === "string")
      throw new Error("The check's server has no port.");
    return `http://127.0.0.1:${address.port}/${page}`;
  }

  // How much the pages told so far, so that a wait can ask for what comes after it.
  public get told(): number {
    return this.reports.length;
  }

  // Which try of a page's address, such as 2 of "started/2", the app asked for first, or null with none within the time.
  public async firstTryAsync(page: string, wait: number): Promise<number | null> {
    const end = Date.now() + wait;
    for (;;) {
      const request = this.requests.find(t => t.startsWith(`/${page}/`));
      if (request !== undefined)
        return Number(request.slice(page.length + 2));
      if (Date.now() >= end)
        return null;
      await pause(CheckSite.PAUSE);
    }
  }

  // Waits for what a page tells after the given count, or fails with all that the pages told.
  public async waitAsync(page: string, kind: string, after: number = 0, wait: number = CheckSite.WAIT): Promise<PageReport> {
    const end = Date.now() + wait;
    while (Date.now() < end) {
      const report = this.reports.slice(after).find(t => t.page === page && t.kind === kind);
      if (report !== undefined)
        return report;
      await pause(CheckSite.PAUSE);
    }
    throw new Error(`/${page} didn't tell "${kind}" within ${wait / 1000} s. The server was asked for ${this.requests.join(", ") || "nothing"}; ` +
      `the pages told ${this.reports.map(t => `/${t.page} ${t.kind}`).join(", ") || "nothing"}.`);
  }

  public async closeAsync(): Promise<void> {
    this.server.closeAllConnections();
    this.server.close();
    await once(this.server, "close");
  }

  private answer(request: IncomingMessage, response: ServerResponse): void {
    const address = (request.url ?? "").slice(1);
    // A page's address may end with the try that typed it.
    const page = address.replace(/\/\d+$/u, "");
    if (page === "tell") {
      let text = "";
      request.setEncoding("utf8").on("data", (t: string) => text += t).on("end", () => {
        this.reports.push(PageReport.parse(text));
        response.writeHead(204).end();
      });
      return;
    }
    this.requests.push(`/${address}`);
    if (page === "file")
      response.writeHead(200, { "content-type": "text/plain", "content-disposition": `attachment; filename="${this.fileName}"` }).end(CheckSite.FILE_TEXT);
    else if (Object.hasOwn(CheckSite.PRESSES, page))
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(CheckSite.format(page));
    else
      response.writeHead(404).end();
  }

  private static format(page: string): string {
    return `<!doctype html><title>${page}</title><link rel="icon" href="data:,"><body style="margin:0">
<a id="press" style="position:fixed;inset:0;background:#dde;font:40px sans-serif" ${CheckSite.PRESSES[page]}>${page}</a><script>
const scale = navigator.platform.startsWith("Win") ? devicePixelRatio : 1;
const tell = kind => navigator.sendBeacon("/tell", JSON.stringify({ page: location.pathname.slice(1), kind,
  x: Math.round((screenX + outerWidth / 2) * scale), y: Math.round((screenY + outerHeight * 0.6) * scale) }));
const tellShown = () => requestAnimationFrame(() => requestAnimationFrame(() => tell("shown")));
addEventListener("pageshow", tellShown);
document.addEventListener("visibilitychange", () => tell(document.visibilityState));
addEventListener("message", t => {
  if (t.origin !== location.origin || t.data !== "Rose")
    return;
  press.textContent = "Signed in as " + t.data;
  press.onclick = () => { tell("pressed"); return false; };
  requestAnimationFrame(() => requestAnimationFrame(() => tell("signed in")));
});
</script>`;
  }
}
