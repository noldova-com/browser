/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { once } from "node:events";
import { createServer, request as forward, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { type AddressInfo, connect, Socket } from "node:net";
import type { Duplex } from "node:stream";

// A request the proxy recorded, with the time it got it, in milliseconds since 1970, and what it was asked for: an address, or a tunnel's host and port.
export class ReceivedRequest {
  public readonly method: string;
  public readonly target: string;
  public readonly time: number;

  public constructor(method: string, target: string, time: number) {
    this.method = method;
    this.target = target;
    this.time = time;
  }

  public toString(): string {
    return `${this.method} ${this.target}`;
  }
}

// Records every request it gets and answers none, except a request for a fixture server's `.test` name, which stands for a public origin:
// that one it passes to the fixture server on loopback, as a proxy passes a request to a public site, so the base judges the name, not the
// proxy's loopback address.
// It logs each connection it takes, each request, each connection it opens to a fixture server and every error, with the ports at both ends and
// the error's code, for a failed test's attachment.
export class RecordingProxy {
  private static readonly LOOPBACK: string = "127.0.0.1";
  private static readonly FIXTURE_SUFFIX: string = ".test";
  private static readonly ESTABLISHED: string = "HTTP/1.1 200 Connection Established\r\n\r\n";

  private readonly server: Server;
  private readonly recorded: ReceivedRequest[] = [];
  private readonly tunnels: Set<Socket> = new Set();
  private readonly logLines: string[] = [];

  private constructor() {
    this.server = createServer((request, response) => {
      const target = URL.parse(request.url ?? "");
      const asked = `${request.method ?? ""} ${request.url ?? ""} from port ${String(request.socket.remotePort)}`;
      if (!Object.isNull(target) && RecordingProxy.isFixture(target.hostname)) {
        this.note(`${asked}, passed`);
        this.pass(request, response, target);
      }
      else {
        this.note(`${asked}, recorded`);
        this.record(request.method ?? "", request);
        request.socket.destroy();
      }
    });
    this.server.on("connection", (socket: Socket) => {
      const port = String(socket.remotePort);
      this.note(`connection from port ${port}`);
      socket.on("error", error => this.note(`connection from port ${port} failed: ${RecordingProxy.describe(error)}`));
      socket.on("close", hadError => this.note(`connection from port ${port} closed${hadError ? " on an error" : ""}`));
    });
    this.server.on("clientError", (error, socket) => {
      this.note(`connection from port ${socket instanceof Socket ? String(socket.remotePort) : "unknown"} sent what isn't HTTP: ${RecordingProxy.describe(error)}`);
      socket.destroy();
    });
    this.server.on("connect", (request, socket) => {
      const target = URL.parse(`http://${request.url ?? ""}`);
      const asked = `CONNECT ${request.url ?? ""} from port ${String(request.socket.remotePort)}`;
      if (!Object.isNull(target) && RecordingProxy.isFixture(target.hostname)) {
        this.note(`${asked}, tunnelled`);
        this.tunnel(socket, Number(target.port));
      }
      else {
        this.note(`${asked}, recorded`);
        this.record("CONNECT", request);
        socket.destroy();
      }
    });
    this.server.on("upgrade", (request, socket) => {
      this.note(`UPGRADE ${request.url ?? ""} from port ${String(request.socket.remotePort)}, recorded`);
      this.record("UPGRADE", request);
      socket.destroy();
    });
  }

  public static async startAsync(): Promise<RecordingProxy> {
    const proxy = new RecordingProxy();
    proxy.server.listen(0, RecordingProxy.LOOPBACK);
    await once(proxy.server, "listening");
    return proxy;
  }

  public get address(): string {
    const address: AddressInfo | string | null = this.server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The recording proxy isn't listening on a port.");
    return `http://${RecordingProxy.LOOPBACK}:${address.port}`;
  }

  // Each line with its time, in the order it happened.
  public get log(): readonly string[] {
    return [...this.logLines];
  }

  public peek(): readonly string[] {
    return this.recorded.map(String);
  }

  public peekReceived(): readonly ReceivedRequest[] {
    return [...this.recorded];
  }

  public take(): readonly string[] {
    return this.recorded.splice(0).map(String);
  }

  public async closeAsync(): Promise<void> {
    const closed = once(this.server, "close");
    for (const tunnel of this.tunnels)
      tunnel.destroy();
    this.server.closeAllConnections();
    this.server.close();
    await closed;
  }

  private static isFixture(hostname: string): boolean {
    return hostname.endsWith(RecordingProxy.FIXTURE_SUFFIX);
  }

  private static describe(error: Error): string {
    return `${"code" in error ? String(error.code) : error.name} ${error.message}`;
  }

  private record(method: string, request: IncomingMessage): void {
    this.recorded.push(new ReceivedRequest(method, request.url ?? "", Date.now()));
  }

  private note(text: string): void {
    this.logLines.push(`${new Date().toISOString()} ${text}`);
  }

  private pass(request: IncomingMessage, response: ServerResponse, target: URL): void {
    const forwarded = `forward to port ${target.port} for port ${String(request.socket.remotePort)}`;
    const passed = forward({ host: RecordingProxy.LOOPBACK, port: Number(target.port), path: `${target.pathname}${target.search}`, method: request.method, headers: request.headers },
      answer => {
        this.note(`${forwarded} answered ${String(answer.statusCode)}`);
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.on("error", () => response.destroy());
        answer.pipe(response);
      });
    passed.on("socket", socket => {
      if (socket.connecting)
        socket.on("connect", () => this.note(`${forwarded} connected from port ${String(socket.localPort)}`));
      else
        this.note(`${forwarded} reused the connection from port ${String(socket.localPort)}`);
    });
    passed.on("error", error => {
      this.note(`${forwarded} failed: ${RecordingProxy.describe(error)}`);
      request.socket.destroy();
    });
    response.on("close", () => passed.destroy());
    request.pipe(passed);
  }

  private tunnel(client: Duplex, port: number): void {
    const server = connect(port, RecordingProxy.LOOPBACK, () => {
      this.note(`tunnel to port ${String(port)} connected from port ${String(server.localPort)}`);
      client.write(RecordingProxy.ESTABLISHED);
      server.pipe(client);
      client.pipe(server);
    });
    this.tunnels.add(server);
    server.on("close", () => {
      this.tunnels.delete(server);
      client.destroy();
    });
    server.on("error", error => {
      this.note(`tunnel to port ${String(port)} failed: ${RecordingProxy.describe(error)}`);
      client.destroy();
    });
    client.on("error", () => server.destroy());
    client.on("close", () => server.destroy());
  }
}
