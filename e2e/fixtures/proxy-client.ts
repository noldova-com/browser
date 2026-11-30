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
import type { Socket } from "node:net";

import type { RecordingProxy } from "./recording-proxy.ts";

// What the recording proxy's own tests use: a fixture server behind it, a client's request or tunnel through it, a port nothing listens on, and its log.
export class ProxyClient {
  private static readonly LOOPBACK: string = "127.0.0.1";
  private static readonly TIME: RegExp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z /u;

  // A fixture server on loopback that sends its headers, then answers each request as `answer` does.
  public static async startFixtureAsync(answer: (request: IncomingMessage, response: ServerResponse) => void): Promise<Server> {
    const started = createServer((sent, response) => {
      response.writeHead(200, { "content-type": "text/plain" });
      answer(sent, response);
    });
    started.listen(0, ProxyClient.LOOPBACK);
    await once(started, "listening");
    return started;
  }

  public static portOf(server: Server): number {
    const address = server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The server isn't listening on a port.");
    return address.port;
  }

  public static async closeAsync(server: Server): Promise<void> {
    const closed = once(server, "close");
    server.closeAllConnections();
    server.close();
    await closed;
  }

  // A port nothing listens on, from a server that listened there and closed.
  public static async freePortAsync(): Promise<number> {
    const probe = createServer();
    probe.listen(0, ProxyClient.LOOPBACK);
    await once(probe, "listening");
    const port = ProxyClient.portOf(probe);
    probe.close();
    await once(probe, "close");
    return port;
  }

  public static sendThrough(proxy: RecordingProxy, url: string): Promise<IncomingMessage> {
    const address = new URL(proxy.address);
    return new Promise<IncomingMessage>((resolve, reject) => {
      const sent = request({ host: address.hostname, port: address.port, path: url }, resolve);
      sent.on("error", reject);
      sent.end();
    });
  }

  public static connectThrough(proxy: RecordingProxy, target: string): Promise<Socket> {
    const address = new URL(proxy.address);
    return new Promise<Socket>((resolve, reject) => {
      const sent = request({ host: address.hostname, port: address.port, method: "CONNECT", path: target });
      sent.on("connect", (_answer, socket) => resolve(socket));
      sent.on("error", reject);
      sent.end();
    });
  }

  // The log's lines without their times; it throws when a line doesn't start with one.
  public static linesOf(proxy: RecordingProxy): string[] {
    const untimed = proxy.log.filter(t => !ProxyClient.TIME.test(t));
    if (untimed.length > 0)
      throw new Error(`A line of the proxy's log has no time: ${untimed.join(", ")}`);
    return proxy.log.map(t => t.replace(ProxyClient.TIME, ""));
  }
}
