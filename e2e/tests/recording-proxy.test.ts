/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { once } from "node:events";
import { createServer, type IncomingMessage, request, type Server, type ServerResponse } from "node:http";
import { connect, type Socket } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { RecordingProxy } from "../fixtures/recording-proxy.ts";

describe("RecordingProxy", () => {
  let proxy: RecordingProxy | null = null;
  let server: Server | null = null;

  afterEach(async () => {
    await proxy?.closeAsync();
    proxy = null;
    if (!Object.isNull(server)) {
      const closed = once(server, "close");
      server.closeAllConnections();
      server.close();
      await closed;
    }
    server = null;
  });

  // A fixture server that sends its headers, then answers each request as `answer` does.
  async function startFixtureAsync(answer: (request: IncomingMessage, response: ServerResponse) => void): Promise<number> {
    const started = createServer((sent, response) => {
      response.writeHead(200, { "content-type": "text/plain" });
      answer(sent, response);
    });
    server = started;
    started.listen(0, "127.0.0.1");
    await once(started, "listening");
    const address = started.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The fixture server isn't listening on a port.");
    return address.port;
  }

  function sendThrough(started: RecordingProxy, url: string): Promise<IncomingMessage> {
    const address = new URL(started.address);
    return new Promise<IncomingMessage>((resolve, reject) => {
      const sent = request({ host: address.hostname, port: address.port, path: url }, resolve);
      sent.on("error", reject);
      sent.end();
    });
  }

  it("ends the answer it passes on when the fixture server breaks it off", async () => {
    // The server sends part of its body, then closes the connection, as a closing fixture server does to an answer still in flight.
    const port = await startFixtureAsync((_, response) => response.write("part", () => response.socket?.destroy()));
    proxy = await RecordingProxy.startAsync();

    const answer = await sendThrough(proxy, `http://broken.test:${String(port)}/`);
    // The client's own answer fails as aborted, which `once` would throw, so the test waits on its close alone.
    const closed = new Promise<void>(resolve => answer.on("close", resolve));
    answer.on("error", () => answer.destroy());
    answer.resume();
    await closed;

    expect(answer.statusCode, "The proxy didn't pass on the fixture server's status.").toBe(200);
    expect(answer.complete, "The proxy ended the broken answer as if it were whole.").toBe(false);
    expect(proxy.peek(), "The proxy recorded a request for a fixture server's .test name.").toEqual([]);
  });

  it("ends its request to the fixture server when the client gives up on a held answer", async () => {
    // The server sends the start of its body, which carries its headers through the proxy, and holds the rest, as a held path does, so only the client
    // giving up can end the exchange before the server closes.
    // The server's unfinished response closes only when its connection does, so its close shows the proxy ended its request.
    const reached = Promise.withResolvers<ServerResponse>();
    const port = await startFixtureAsync((_, response) => {
      response.write("start", () => reached.resolve(response));
    });
    proxy = await RecordingProxy.startAsync();

    const answer = await sendThrough(proxy, `http://held.test:${String(port)}/`);
    const held = await reached.promise;
    const left = once(held, "close");
    answer.on("error", () => undefined);
    answer.destroy();
    await left;

    expect(answer.statusCode, "The proxy didn't pass on the held answer's headers.").toBe(200);
    expect(proxy.peek(), "The proxy recorded a request for a fixture server's .test name.").toEqual([]);
  });

  // A port nothing listens on, from a server that listened there and closed.
  async function freePortAsync(): Promise<number> {
    const probe = createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const address = probe.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The probe server isn't listening on a port.");
    probe.close();
    await once(probe, "close");
    return address.port;
  }

  function connectThrough(started: RecordingProxy, target: string): Promise<Socket> {
    const address = new URL(started.address);
    return new Promise<Socket>((resolve, reject) => {
      const sent = request({ host: address.hostname, port: address.port, method: "CONNECT", path: target });
      sent.on("connect", (_answer, socket) => resolve(socket));
      sent.on("error", reject);
      sent.end();
    });
  }

  // The log's lines without their times, after checking each starts with one.
  function linesOf(started: RecordingProxy): string[] {
    const times = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z /u;
    expect(started.log.filter(t => !times.test(t)), "A line of the proxy's log has no time.").toEqual([]);
    return started.log.map(t => t.replace(times, ""));
  }

  it("logs the connection a client opens, its request, the forward's own port and the answer, in order", async () => {
    const port = await startFixtureAsync((_, response) => response.end("ok"));
    proxy = await RecordingProxy.startAsync();

    const answer = await sendThrough(proxy, `http://logged.test:${String(port)}/a`);
    const client = String(answer.socket.localPort);
    answer.resume();
    await once(answer, "end");

    expect(linesOf(proxy).filter(t => !t.includes(" closed")), "The proxy's log doesn't follow the passed request.").toEqual([
      `connection from port ${client}`,
      `GET http://logged.test:${String(port)}/a from port ${client}, passed`,
      expect.stringMatching(new RegExp(`^forward to port ${String(port)} for port ${client} connected from port \\d+$`, "u")),
      `forward to port ${String(port)} for port ${client} answered 200`
    ]);
  });

  it("logs a forward that fails with its error's code, and the client's connection it then closes", async () => {
    const port = await freePortAsync();
    proxy = await RecordingProxy.startAsync();
    const started = proxy;

    await expect(sendThrough(started, `http://gone.test:${String(port)}/`), "The client got an answer from a fixture server that isn't there.").rejects.toThrow();

    await expect.poll(() => linesOf(started).filter(t => / failed: | closed/u.test(t)), { message: "The proxy's log doesn't show the failed forward." }).toEqual([
      expect.stringMatching(new RegExp(`^forward to port ${String(port)} for port \\d+ failed: ECONNREFUSED connect ECONNREFUSED 127\\.0\\.0\\.1:${String(port)}$`, "u")),
      expect.stringMatching(/^connection from port \d+ closed$/u)
    ]);
  });

  it("logs a recorded request, a tunnel it opens with its own port, a tunnel that fails and a client that doesn't speak HTTP", async () => {
    const port = await startFixtureAsync((_, response) => response.end("ok"));
    const gone = await freePortAsync();
    proxy = await RecordingProxy.startAsync();
    const started = proxy;
    const address = new URL(started.address);

    await expect(sendThrough(started, "http://example.com/"), "The proxy answered a request it records.").rejects.toThrow();
    const tunnel = await connectThrough(started, `tunnel.test:${String(port)}`);
    tunnel.destroy();
    await expect(connectThrough(started, `gone.test:${String(gone)}`), "The proxy opened a tunnel to a fixture server that isn't there.").rejects.toThrow();
    const raw = connect(Number(address.port), address.hostname);
    raw.on("error", () => undefined);
    raw.end("NOT HTTP\r\n\r\n");

    await expect.poll(() => linesOf(started).filter(t => !t.startsWith("connection from port ") || t.includes(" sent ")), { message: "The proxy's log doesn't show each exchange." }).toEqual([
      expect.stringMatching(/^GET http:\/\/example\.com\/ from port \d+, recorded$/u),
      expect.stringMatching(new RegExp(`^CONNECT tunnel\\.test:${String(port)} from port \\d+, tunnelled$`, "u")),
      expect.stringMatching(new RegExp(`^tunnel to port ${String(port)} connected from port \\d+$`, "u")),
      expect.stringMatching(new RegExp(`^CONNECT gone\\.test:${String(gone)} from port \\d+, tunnelled$`, "u")),
      expect.stringMatching(new RegExp(`^tunnel to port ${String(gone)} failed: ECONNREFUSED connect ECONNREFUSED 127\\.0\\.0\\.1:${String(gone)}$`, "u")),
      expect.stringMatching(/^connection from port \d+ sent what isn't HTTP: HPE_\w+ /u)
    ]);
    expect(started.take(), "The proxy didn't record the request for a public name.").toEqual(["GET http://example.com/"]);
  });
});
