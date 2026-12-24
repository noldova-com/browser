/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { addAbortSignal, PassThrough, type Transform } from "node:stream";
import { createGunzip } from "node:zlib";

import { FilterDownloadException } from "../exceptions/filter-download.exception.ts";
import { Resources } from "../resources.ts";

// Reads over Node's HTTP client, not its fetch: up to Node 24.23, fetch ends the whole process when a server closes the connection
// while the answer's reader is behind, and no code can catch that.
export class Download {
  public static async readAsync(url: string, redirect: "follow" | "error", milliseconds: number, signal: AbortSignal): Promise<Uint8Array> {
    const stopping: AbortSignal = AbortSignal.any([signal, AbortSignal.timeout(milliseconds)]);
    try {
      const response: IncomingMessage = await Download.openAsync(new URL(url), redirect === "follow" ? Resources.maximumDownloadRedirects : 0, stopping);
      if (response.statusCode !== 200) {
        response.destroy();
        throw new FilterDownloadException(url, Resources.formatHttpStatus(Number(response.statusCode)));
      }
      return await Download.readBodyAsync(url, response, stopping);
    }
    catch (error: unknown) {
      stopping.throwIfAborted();
      throw error;
    }
  }

  // Gives the first answer that isn't a redirect, or the redirect itself when it leaves the address's scheme, as https for http, or once no more may be followed.
  private static async openAsync(url: URL, redirects: number, signal: AbortSignal): Promise<IncomingMessage> {
    const response: IncomingMessage = await new Promise<IncomingMessage>((resolve, reject) => {
      const options: https.RequestOptions = { headers: Resources.downloadHeaders, signal };
      // A connection can close with neither an answer nor an error, as after a 101 that nobody asked for.
      // A connection that is reset fails its request, and then ends an answer that names no length as if it were whole, so the failure has to end it first.
      const read = (answer: IncomingMessage): void => {
        request.on("error", error => {
          if (!answer.complete)
            answer.destroy(error);
        });
        resolve(answer);
      };
      const request: http.ClientRequest = (url.protocol === "https:" ? https : http).get(url, options, read).on("error", reject).on("close", () => reject(new FilterDownloadException(url.href, Resources.noAnswer)));
    });
    const { location }: http.IncomingHttpHeaders = response.headers;
    if (redirects === 0 || Object.isUndefined(location) || !Resources.redirectStatuses.includes(Number(response.statusCode)))
      return response;
    const next: URL = new URL(location, url);
    if (next.protocol !== url.protocol)
      return response;
    response.destroy();
    return Download.openAsync(next, redirects - 1, signal);
  }

  // The decoder alone decides when the reading ends: at its last byte, at the answer's error, at the signal or past the size limit. Waiting for the answer
  // to close too, as pipeline does, never ends once the server closed the connection while the decoder still had more to give.
  // Each piece the decoder unpacks waits for another thread, so on a busy computer a list in Node's own pieces of 16 KB takes seconds.
  private static async readBodyAsync(url: string, response: IncomingMessage, signal: AbortSignal): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let length: number = 0;
    const decoder: Transform = addAbortSignal(signal, response.headers["content-encoding"] === "gzip" ? createGunzip({ chunkSize: Resources.unpackedPieceBytes }) : new PassThrough());
    response.on("error", error => decoder.destroy(error)).pipe(decoder);
    try {
      for await (const part of decoder as AsyncIterable<Uint8Array>) {
        length += part.byteLength;
        if (length > Resources.maximumFilterBytes)
          throw new FilterDownloadException(url, Resources.filterListTooLarge);
        parts.push(part);
      }
    }
    finally {
      response.destroy();
    }
    return Buffer.concat(parts);
  }
}
