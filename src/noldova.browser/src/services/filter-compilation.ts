/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { Worker } from "node:worker_threads";

import { FilterCompilationException } from "../exceptions/filter-compilation.exception.ts";
import type { FilterTexts } from "../models/filter-texts.ts";
import { Resources } from "../resources.ts";

// Reading the lists takes a good part of a second, so a thread of its own does it and the runtime goes on.
export class FilterCompilation {
  public static runAsync(texts: FilterTexts, signal: AbortSignal): Promise<Uint8Array> {
    const { promise, resolve, reject }: PromiseWithResolvers<Uint8Array> = Promise.withResolvers<Uint8Array>();
    const worker: Worker = new Worker(new URL(Resources.formatFilterWorker(path.extname(import.meta.url)), import.meta.url), { workerData: texts });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(new FilterCompilationException()));
    const stop: () => void = () => void worker.terminate();
    signal.addEventListener("abort", stop, { once: true });
    return promise.finally(() => signal.removeEventListener("abort", stop));
  }
}
