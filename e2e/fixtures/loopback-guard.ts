/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FixtureServers } from "./fixture-servers.ts";
import type { RecordingProxy } from "./recording-proxy.ts";
import type { ViewRequest, ViewRequests } from "./view-requests.ts";

export class LoopbackGuard {
  private static readonly REFUSED: string = "net::ERR_BLOCKED_BY_CLIENT";
  private static readonly NETWORK_SCHEMES: ReadonlySet<string> = new Set(["http:", "https:", "ws:", "wss:"]);

  private readonly servers: FixtureServers;
  private readonly proxy: RecordingProxy;
  private readonly requests: Pick<ViewRequests, "peekAsync" | "takeAsync">;

  public constructor(servers: FixtureServers, proxy: RecordingProxy, requests: Pick<ViewRequests, "peekAsync" | "takeAsync">) {
    this.servers = servers;
    this.proxy = proxy;
    this.requests = requests;
  }

  // The proxy's requests whose end no view's session has reported yet. The proxy may have a request before its session tells that it was sent, so
  // no request in flight doesn't say that each has ended.
  public async listUnendedAsync(): Promise<readonly string[]> {
    const ended = new Set((await this.requests.peekAsync()).flatMap(t => LoopbackGuard.targetsOf(t)));
    return this.proxy.peek().filter(t => !ended.has(t.slice(t.indexOf(" ") + 1)));
  }

  public async takeViolationsAsync(): Promise<readonly string[]> {
    const hosts = this.servers.hosts;
    const sent = (await this.requests.takeAsync()).filter(t => LoopbackGuard.leaves(t, hosts));
    return [
      ...this.proxy.take().map(t => `The recording proxy received ${t}.`),
      ...sent.map(t => `A view's request to ${t.url} ${t.error === null ? "completed" : `ended with ${t.error}`}.`)
    ];
  }

  // What the proxy is asked for: the address without its fragment, or for a secure address its host and port alone.
  private static targetsOf(request: ViewRequest): readonly string[] {
    const url = URL.parse(request.url);
    if (url === null)
      return [];
    url.hash = "";
    const isSecure = url.protocol === "https:" || url.protocol === "wss:";
    return [isSecure || url.protocol === "ws:" ? `${url.hostname}:${url.port === "" ? isSecure ? "443" : "80" : url.port}` : url.href];
  }

  private static leaves(request: ViewRequest, hosts: ReadonlySet<string>): boolean {
    const url = URL.parse(request.url);
    return url !== null && LoopbackGuard.NETWORK_SCHEMES.has(url.protocol) && !hosts.has(url.host) && request.error !== LoopbackGuard.REFUSED;
  }
}
