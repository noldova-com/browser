/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { createServer, type IncomingHttpHeaders, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { SearchEngine } from "@noldova/browser.protocol";

import { SearchSite } from "../../src/models/search-site.ts";

// Answers suggestion requests over HTTP as a search engine does, with what each test puts there.
export class SearchServer implements AsyncDisposable {
  public readonly requests: string[] = [];
  public headers: IncomingHttpHeaders = {};
  public answerWith: (response: ServerResponse) => void = t => t.end(JSON.stringify(["rust", ["rust lang"]]));
  private readonly server: Server = createServer((request, response) => {
    this.requests.push(String(request.url));
    this.headers = request.headers;
    this.answerWith(response);
  });

  public static async startAsync(): Promise<SearchServer> {
    const server: SearchServer = new SearchServer();
    server.server.listen(0, "127.0.0.1");
    await once(server.server, "listening");
    return server;
  }

  public get address(): string {
    const { port }: AddressInfo = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  public get sites(): readonly SearchSite[] {
    return [SearchEngine.DuckDuckGo, SearchEngine.Bing].map(t => new SearchSite(t, /^search\.test$/u, "https://search.test/?q=", `${this.address}/${t}?q=`));
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    this.server.close();
    await once(this.server, "close");
  }
}
