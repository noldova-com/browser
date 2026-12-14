/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { workerData } from "node:worker_threads";

import type { FilterStoring } from "./filter-storing.ts";

interface IFilterCompiler {
  compile(texts: FilterStoring): Uint8Array;
}

interface IFilterStore {
  writeAsync(bytes: Uint8Array, updatedAt: number): Promise<unknown>;
}

interface ICompilerModule {
  readonly FilterCompiler: IFilterCompiler;
}

interface IStoreModule {
  readonly FilterStore: new(readFolderAsync: () => Promise<string>) => IFilterStore;
}

// Builds and stores lists with the app's own copy of the module, so every rule passes the checks an update's does. It is a thread of its
// own, since that copy brings its own context packages, and one thread takes a single copy of them.
const storing: FilterStoring = workerData;
const services = path.join(storing.moduleFolder, "src", "services");
const { FilterCompiler }: ICompilerModule = await import(pathToFileURL(path.join(services, "filter-compiler.js")).href);
const bytes = FilterCompiler.compile(storing);
if (storing.staleNames.length === 0) {
  const { FilterStore }: IStoreModule = await import(pathToFileURL(path.join(services, "filter-store.js")).href);
  await new FilterStore(() => Promise.resolve(storing.workFolder)).writeAsync(bytes, Date.now());
}
const folder = path.join(storing.workFolder, "filters");
await mkdir(folder, { recursive: true });
for (const name of storing.staleNames)
  await writeFile(path.join(folder, name), bytes);
