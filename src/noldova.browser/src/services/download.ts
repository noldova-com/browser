/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { PassThrough, type Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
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
      return await Download.readBodyAsync(url, response);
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
      (url.protocol === "https:" ? https : http).get(url, options, resolve).on("error", reject);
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

  private static async readBodyAsync(url: string, response: IncomingMessage): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let length: number = 0;
    const decoder: Transform = response.headers["content-encoding"] === "gzip" ? createGunzip() : new PassThrough();
    await pipeline(response, decoder, async (body: AsyncIterable<Uint8Array>) => {
      for await (const part of body) {
        length += part.byteLength;
        if (length > Resources.maximumFilterBytes)
          throw new FilterDownloadException(url, Resources.filterListTooLarge);
        parts.push(part);
      }
    });
    return Buffer.concat(parts);
  }
}
