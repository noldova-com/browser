/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FilterDownloadException } from "../exceptions/filter-download.exception.ts";
import { Resources } from "../resources.ts";

export class Download {
  public static async readAsync(url: string, redirect: "follow" | "error", milliseconds: number, signal: AbortSignal): Promise<Uint8Array> {
    const response: Response = await fetch(url, { credentials: "omit", redirect, signal: AbortSignal.any([signal, AbortSignal.timeout(milliseconds)]) });
    if (!response.ok || Object.isNull(response.body))
      throw new FilterDownloadException(url, Resources.formatHttpStatus(response.status));
    const parts: Uint8Array[] = [];
    let length: number = 0;
    for await (const part of response.body) {
      length += part.byteLength;
      if (length > Resources.maximumFilterBytes)
        throw new FilterDownloadException(url, Resources.filterListTooLarge);
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
}
