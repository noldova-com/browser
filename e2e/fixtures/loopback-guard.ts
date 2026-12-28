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
  private static readonly TUNNEL_PORTS: ReadonlyMap<string, string> = new Map([["https:", "443"], ["wss:", "443"], ["ws:", "80"]]);

  private readonly servers: FixtureServers;
  private readonly proxy: RecordingProxy;
  private readonly requests: Pick<ViewRequests, "peekEndsAsync" | "takeAsync">;

  public constructor(servers: FixtureServers, proxy: RecordingProxy, requests: Pick<ViewRequests, "peekEndsAsync" | "takeAsync">) {
    this.servers = servers;
    this.proxy = proxy;
    this.requests = requests;
  }

  // The proxy's requests whose end no view's session has reported yet. The proxy may have a request before its session tells that it was sent, so
  // no request in flight doesn't say that each has ended. An end counts only for a request the proxy had by then, so an earlier request to the same
  // target ends no later one, while the one end of a request the engine sent twice counts for both sends. One the base refused never left the app.
  public async listUnendedAsync(): Promise<readonly string[]> {
    const ends = (await this.requests.peekEndsAsync()).filter(t => t.request.error !== LoopbackGuard.REFUSED);
    return this.proxy.peekReceived().filter(t => !ends.some(end => end.time >= t.time && LoopbackGuard.targetOf(end.request) === t.target)).map(String);
  }

  public async takeViolationsAsync(): Promise<readonly string[]> {
    const hosts = this.servers.hosts;
    const sent = (await this.requests.takeAsync()).map(t => t.request).filter(t => LoopbackGuard.leaves(t, hosts));
    return [
      ...this.proxy.take().map(t => `The recording proxy received ${t}.`),
      ...sent.map(t => `A view's request to ${t.url} ${t.error === null ? "completed" : `ended with ${t.error}`}.`)
    ];
  }

  // What the proxy is asked for: the address without its fragment, or the host and port alone of one that goes through a tunnel.
  private static targetOf(request: ViewRequest): string | null {
    const url = URL.parse(request.url);
    if (url === null)
      return null;
    url.hash = "";
    const tunnelPort = LoopbackGuard.TUNNEL_PORTS.get(url.protocol);
    return tunnelPort === undefined ? url.href : `${url.hostname}:${url.port === "" ? tunnelPort : url.port}`;
  }

  private static leaves(request: ViewRequest, hosts: ReadonlySet<string>): boolean {
    const url = URL.parse(request.url);
    return url !== null && LoopbackGuard.NETWORK_SCHEMES.has(url.protocol) && !hosts.has(url.host) && request.error !== LoopbackGuard.REFUSED;
  }
}
