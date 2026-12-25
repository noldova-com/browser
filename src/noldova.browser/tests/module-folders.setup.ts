/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";

import { TemporaryRoot } from "./fixtures/temporary-root.fixture.ts";

declare module "vitest" {
  export interface ProvidedContext {
    moduleFolders: string;
  }
}

// The part of Vitest's project used here. Its own type brings a browser's types, which a runtime part's code must not see.
interface IFolderProvider {
  provide(key: "moduleFolders", folder: string): void;
}

// The folder that holds each test context's module folder. It goes once every test process has ended, since Windows keeps a file that one has open.
export default async function prepareAsync(project: IFolderProvider): Promise<() => Promise<void>> {
  const folder: string = await mkdtemp(path.join(TemporaryRoot.path, "noldova-browser-modules-"));
  project.provide("moduleFolders", folder);
  return () => rm(folder, { recursive: true, force: true });
}
