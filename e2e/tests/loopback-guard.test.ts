/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { request } from "node:http";

import { afterEach, describe, expect, it, vi } from "vitest";

import { FixtureServers } from "../fixtures/fixture-servers.ts";
import { LoopbackGuard } from "../fixtures/loopback-guard.ts";
import { RecordingProxy } from "../fixtures/recording-proxy.ts";
import { ViewRequest, ViewRequestEnd } from "../fixtures/view-requests.ts";

class RecordedRequests {
  private readonly pending: ViewRequestEnd[] = [];

  public end(...requests: readonly ViewRequest[]): void {
    this.pending.push(...requests.map(t => new ViewRequestEnd(t, Date.now())));
  }

  public async peekEndsAsync(): Promise<readonly ViewRequestEnd[]> {
    return [...this.pending];
  }

  public async takeAsync(): Promise<readonly ViewRequestEnd[]> {
    return this.pending.splice(0);
  }
}

describe("LoopbackGuard", () => {
  const servers = new FixtureServers();
  let proxy: RecordingProxy | null = null;

  afterEach(async () => {
    await servers.closeAsync();
    await proxy?.closeAsync();
    proxy = null;
  });

  async function startAsync(): Promise<{ guard: LoopbackGuard; requests: RecordedRequests; proxy: RecordingProxy; origin: string }> {
    const server = await servers.startAsync("allowed.localhost", { "/": "<p>Allowed</p>" });
    const started = await RecordingProxy.startAsync();
    proxy = started;
    const requests = new RecordedRequests();
    return { guard: new LoopbackGuard(servers, started, requests), requests, proxy: started, origin: server.origin };
  }

  async function sendThroughAsync(started: RecordingProxy, method: string = "GET", path: string = "http://outside.example/pixel.png"): Promise<void> {
    const address = new URL(started.address);
    await new Promise<void>(resolve => {
      const sent = request({ host: address.hostname, port: address.port, method, path });
      sent.once("error", () => resolve());
      sent.end();
    });
  }

  it("passes a fixture server's request, by its name or its address, a request the base refused and a request with no network", async () => {
    const { guard, requests, origin } = await startAsync();
    const port = new URL(origin).port;
    requests.end(new ViewRequest(`${origin}/`, null), new ViewRequest(`http://127.0.0.1:${port}/`, "net::ERR_ABORTED"),
      new ViewRequest("http://outside.example/", "net::ERR_BLOCKED_BY_CLIENT"), new ViewRequest("data:text/plain,inline", null),
      new ViewRequest("not a url", null));

    expect(await guard.takeViolationsAsync()).toEqual([]);
  });

  it("reports a request to another host that completed or failed after it left the app", async () => {
    const { guard, requests } = await startAsync();
    requests.end(new ViewRequest("https://outside.example/", null), new ViewRequest("ws://127.0.0.1:1/", "net::ERR_CONNECTION_REFUSED"));

    expect(await guard.takeViolationsAsync()).toEqual([
      "A view's request to https://outside.example/ completed.",
      "A view's request to ws://127.0.0.1:1/ ended with net::ERR_CONNECTION_REFUSED."
    ]);
  });

  it("reports each request the recording proxy received, once", async () => {
    const { guard, proxy: started } = await startAsync();
    await sendThroughAsync(started);

    expect(await guard.takeViolationsAsync()).toEqual(["The recording proxy received GET http://outside.example/pixel.png."]);
    expect(await guard.takeViolationsAsync()).toEqual([]);
  });

  it("lists a request the recording proxy received until a view reports its end, also when the engine sent it twice, and takes nothing", async () => {
    const { guard, requests, proxy: started } = await startAsync();
    const before = await guard.listUnendedAsync();
    await sendThroughAsync(started);
    await sendThroughAsync(started);
    requests.end(new ViewRequest("http://outside.example/other.png", null), new ViewRequest("not a url", null));
    const open = await guard.listUnendedAsync();
    requests.end(new ViewRequest("http://outside.example/pixel.png#part", "net::ERR_EMPTY_RESPONSE"));

    expect([before, open, await guard.listUnendedAsync()]).toEqual([[], ["GET http://outside.example/pixel.png", "GET http://outside.example/pixel.png"], []]);
    expect((await guard.takeViolationsAsync()).length).toBe(4);
  });

  for (const [url, target] of [["https://outside.example/a", "outside.example:443"], ["wss://outside.example:8443/a", "outside.example:8443"], ["ws://outside.example/a", "outside.example:80"]] as const)
    it(`takes the end of ${url} for the end of the tunnel to ${target}`, async () => {
      const { guard, requests, proxy: started } = await startAsync();
      await sendThroughAsync(started, "CONNECT", target);
      const open = await guard.listUnendedAsync();
      requests.end(new ViewRequest(url, "net::ERR_TUNNEL_CONNECTION_FAILED"));

      expect([open, await guard.listUnendedAsync()]).toEqual([[`CONNECT ${target}`], []]);
    });

  async function passMillisecondAsync(): Promise<void> {
    const now = Date.now();
    await vi.waitFor(() => expect(Date.now()).toBeGreaterThan(now), { interval: 1 });
  }

  it("takes no refusal for the end of a request the proxy received later or before it", async () => {
    const { guard, requests, proxy: started } = await startAsync();
    const refused = new ViewRequest("http://outside.example/pixel.png", "net::ERR_BLOCKED_BY_CLIENT");
    requests.end(refused);
    await sendThroughAsync(started);
    requests.end(refused);
    const open = await guard.listUnendedAsync();
    requests.end(new ViewRequest("http://outside.example/pixel.png", "net::ERR_EMPTY_RESPONSE"));

    expect([open, await guard.listUnendedAsync()]).toEqual([["GET http://outside.example/pixel.png"], []]);
  });

  for (const [method, target, first, second] of [["GET", "http://outside.example/a", "http://outside.example/a", "http://outside.example/a"],
    ["CONNECT", "outside.example:443", "https://outside.example/a", "https://outside.example/b"]] as const)
    it(`waits for the second of two requests by ${method} to one target after the first one's end`, async () => {
      const { guard, requests, proxy: started } = await startAsync();
      await sendThroughAsync(started, method, target);
      requests.end(new ViewRequest(first, "net::ERR_EMPTY_RESPONSE"));
      await passMillisecondAsync();
      await sendThroughAsync(started, method, target);
      const open = await guard.listUnendedAsync();
      requests.end(new ViewRequest(second, "net::ERR_EMPTY_RESPONSE"));

      expect([open, await guard.listUnendedAsync()]).toEqual([[`${method} ${target}`], []]);
    });

  it("lets a peek at the recording proxy leave its records for the guard", async () => {
    const { guard, proxy: started } = await startAsync();
    await sendThroughAsync(started);

    expect(started.peek()).toEqual(["GET http://outside.example/pixel.png"]);
    expect(await guard.takeViolationsAsync()).toEqual(["The recording proxy received GET http://outside.example/pixel.png."]);
  });
});
