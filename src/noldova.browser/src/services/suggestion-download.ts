/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import http, { type IncomingMessage } from "node:http";
import https from "node:https";

import { SuggestionsUnreadException } from "../exceptions/suggestions-unread.exception.ts";
import { Resources } from "../resources.ts";

// Reads a search engine's answer over Node's HTTP client, not its fetch, for the reason Download gives. It follows no redirect.
export class SuggestionDownload {
  public static async readAsync(url: URL, signal: AbortSignal): Promise<string> {
    const stopping: AbortSignal = AbortSignal.any([signal, AbortSignal.timeout(Resources.suggestionMilliseconds)]);
    const response: IncomingMessage = await new Promise<IncomingMessage>((resolve, reject) => {
      (url.protocol === "https:" ? https : http).get(url, { headers: Resources.suggestionHeaders, signal: stopping }, resolve).on("error", reject)
        .on("close", () => reject(new SuggestionsUnreadException(null)));
    });
    try {
      if (response.statusCode !== 200)
        throw new SuggestionsUnreadException(Number(response.statusCode));
      const parts: Uint8Array[] = [];
      let length: number = 0;
      for await (const part of response as AsyncIterable<Uint8Array>) {
        length += part.byteLength;
        if (length > Resources.maximumSuggestionBytes)
          throw new SuggestionsUnreadException(null);
        parts.push(part);
      }
      return Buffer.concat(parts).toString("utf8");
    }
    finally {
      response.destroy();
    }
  }
}
