/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash, randomBytes } from "node:crypto";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { once } from "node:events";
import { ClientRequest, createServer, IncomingMessage, type Server } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { deflateRawSync, gzipSync } from "node:zlib";

import { FilterSource } from "../../src/models/filter-source.ts";
import type { ScriptletIndex } from "../../src/models/scriptlet-index.ts";
import { ScriptletSource } from "../../src/models/scriptlet-source.ts";
import { Resources } from "../../src/resources.ts";
import { FilterDownloads } from "../../src/services/filter-downloads.ts";
import { KeptFilterTexts } from "../../src/services/kept-filter-texts.ts";
import { ScriptletArchive } from "../../src/services/scriptlet-archive.ts";

// Serves one filter list and the scriptlets over HTTP, as their hosts do, with what each test puts there.
export class FilterServer implements AsyncDisposable {
  public static readonly scriptlets: string = JSON.stringify({
    redirects: [],
    scriptlets: [{ name: "mark.js", aliases: [], body: "function (name) { globalThis[name] = true; }", dependencies: [] }]
  });
  public static readonly archive: Buffer = FilterServer.pack();
  public static readonly index: ScriptletIndex = {
    files: [{ path: "js/resources/mark.js", offset: 4, length: FilterServer.archive.length - 4 }],
    scriptlets: [{ name: "mark.js", aliases: ["m.js"], dependencies: [], world: "ISOLATED", requiresTrust: true, file: 0, start: 7, end: 51 }]
  };
  public readonly requests: string[] = [];
  public list: string = "! Title: Test\n||ads.example^\n";
  public archive: Buffer = FilterServer.archive;
  public archiveStatus: number = 200;
  public holdsArchive: boolean = false;
  public status: number = 200;
  private reportHeld: () => void = () => undefined;
  // Settles once the server holds an archive's request back, which it never answers.
  public readonly held: Promise<void> = new Promise<void>(resolve => this.reportHeld = resolve);
  public readonly lists: Map<string, string> = new Map<string, string>();
  private readonly server: Server = createServer((request, response) => {
    this.requests.push(String(request.url));
    if (request.url === "/moved.txt")
      response.writeHead(302, { location: "/list.txt" }).end();
    else if (request.url === "/old.zip")
      response.writeHead(302, { location: "/scriptlets.zip" }).end();
    else if (request.url === "/around.zip")
      response.writeHead(302, { location: "/around.zip" }).end();
    else if (request.url === "/other-scheme.zip")
      response.writeHead(302, { location: this.address("/scriptlets.zip").replace("http:", "https:") }).end();
    else if (request.url === "/packed.txt")
      response.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync(this.list));
    else if (request.url === "/closed.txt") {
      request.socket.write("HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-encoding: gzip\r\n\r\n");
      request.socket.end(gzipSync(this.list));
    }
    else if (request.url === "/plain.txt")
      request.socket.end(`HTTP/1.1 200 OK\r\nconnection: close\r\n\r\n${this.list}`);
    else if (request.url === "/half.txt") {
      const packed: Buffer = gzipSync(this.list);
      request.socket.write("HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-encoding: gzip\r\n\r\n");
      request.socket.end(packed.subarray(0, packed.length / 2));
    }
    else if (request.url === "/unpacks.txt") {
      request.socket.write("HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-encoding: gzip\r\n\r\n");
      // Random bytes hardly pack, so part of the answer is still unread once the zeros alone passed the limit: without that, a download that never ends isn't caught.
      request.socket.end(gzipSync(Buffer.concat([Buffer.alloc(Resources.maximumFilterBytes + Resources.unpackedPieceBytes), randomBytes(81_000)])));
    }
    else if (request.url === "/upgraded.txt")
      request.socket.write("HTTP/1.1 101 Switching Protocols\r\nconnection: upgrade\r\nupgrade: websocket\r\n\r\n");
    else if (request.url === "/stalled.txt")
      response.writeHead(200).write(this.list);
    else if (request.url === "/cut.txt")
      request.socket.end(`HTTP/1.1 200 OK\r\ncontent-length: ${this.list.length + 1}\r\n\r\n${this.list}`);
    else if (request.url === "/reset.txt")
      FilterServer.resetOnceRead(request.socket, this.list);
    else if (request.url?.endsWith(".zip") === true && this.holdsArchive)
      this.reportHeld();
    else if (request.url?.endsWith(".zip") === true)
      response.writeHead(this.archiveStatus).end(this.archive);
    else if (this.lists.has(String(request.url)))
      response.writeHead(200).end(this.lists.get(String(request.url)));
    else
      response.writeHead(this.status).end(this.list);
  });

  public static async startAsync(): Promise<FilterServer> {
    const started: FilterServer = new FilterServer();
    started.server.listen(0, "127.0.0.1");
    await once(started.server, "listening");
    return started;
  }

  // Fails the next request of this process with the error, once its answer has arrived whole.
  public static failOnceArrived(error: Error): void {
    const listen = (message: unknown): void => {
      unsubscribe("http.client.response.finish", listen);
      const [request, response]: readonly unknown[] = ["request", "response"].map(t => Reflect.get(Object(message), t));
      if (request instanceof ClientRequest && response instanceof IncomingMessage)
        response.once("end", () => request.emit("error", error));
    };
    subscribe("http.client.response.finish", listen);
  }

  public downloads(folder: string, list: string = "/list.txt", isTrusted: boolean = true, isSupplement: boolean = false): FilterDownloads {
    return this.downloadsOf(folder, [new FilterSource("Test", this.address(list), isTrusted, isSupplement)]);
  }

  // The list each test puts at /list.txt, and one of its own at another address.
  public twoDownloads(folder: string): FilterDownloads {
    return this.downloadsOf(folder, [new FilterSource("Test", this.address("/list.txt"), true), new FilterSource("Other", this.address("/other.txt"))]);
  }

  public scriptletArchive(folder: string, ...paths: readonly string[]): ScriptletArchive {
    const hash: string = createHash("sha256").update(FilterServer.archive).digest("hex");
    return new ScriptletArchive(new ScriptletSource(paths.map(t => this.address(t)), hash, () => FilterServer.index), () => Promise.resolve(folder));
  }

  public address(path: string): string {
    const address: AddressInfo | string | null = this.server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new TypeError("The server isn't listening.");
    return `http://127.0.0.1:${address.port}${path}`;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    this.server.close();
    await once(this.server, "close");
  }

  // Sends the text with no length, and resets the connection once the client, in this same process, has read the answer's start.
  private static resetOnceRead(socket: Socket, text: string): void {
    const reset = (): void => {
      unsubscribe("http.client.response.finish", reset);
      socket.resetAndDestroy();
    };
    subscribe("http.client.response.finish", reset);
    socket.write(`HTTP/1.1 200 OK\r\nconnection: close\r\n\r\n${text}`);
  }

  // Stands for the archive: some bytes before the one compressed file, whose function starts after other text.
  private static pack(): Buffer {
    return Buffer.concat([Buffer.from("PK.."), deflateRawSync("export function (name) { globalThis[name] = true; }\nafter();")]);
  }

  private downloadsOf(folder: string, sources: readonly FilterSource[]): FilterDownloads {
    return new FilterDownloads(sources, this.scriptletArchive(folder, "/scriptlets.zip"), new KeptFilterTexts(() => Promise.resolve(folder)));
  }
}
