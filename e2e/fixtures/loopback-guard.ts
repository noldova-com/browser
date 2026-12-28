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

  // The expected violations not recorded yet, each as often as it is still missing. The proxy may have a request before its view's session tells
  // that it was sent, so no request in flight doesn't say that each one's end is recorded.
  public async listMissingAsync(expected: readonly string[]): Promise<readonly string[]> {
    const missing = [...expected];
    for (const violation of this.describe(this.proxy.peek(), await this.requests.peekAsync())) {
      const index = missing.indexOf(violation);
      if (index >= 0)
        missing.splice(index, 1);
    }
    return missing;
  }

  public async takeViolationsAsync(): Promise<readonly string[]> {
    const requests = await this.requests.takeAsync();
    return this.describe(this.proxy.take(), requests);
  }

  private describe(received: readonly string[], requests: readonly ViewRequest[]): readonly string[] {
    const hosts = this.servers.hosts;
    return [
      ...received.map(t => `The recording proxy received ${t}.`),
      ...requests.filter(t => LoopbackGuard.leaves(t, hosts)).map(t => `A view's request to ${t.url} ${t.error === null ? "completed" : `ended with ${t.error}`}.`)
    ];
  }

  private static leaves(request: ViewRequest, hosts: ReadonlySet<string>): boolean {
    const url = URL.parse(request.url);
    return url !== null && LoopbackGuard.NETWORK_SCHEMES.has(url.protocol) && !hosts.has(url.host) && request.error !== LoopbackGuard.REFUSED;
  }
}
