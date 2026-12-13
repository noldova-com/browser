/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolSession } from "@noldova/desktop.runtime";

import type { IShareReference } from "./i-share-reference.ts";
import type { IShareSnapshot } from "./i-share-snapshot.ts";
import type { IShareStop } from "./i-share-stop.ts";
import type { IShareTargetName } from "./i-share-target-name.ts";

export interface IShareTarget {
  readonly targetId: string;
  rename(name: IShareTargetName): void;
  bind(session: ToolSession): void;
  unbind(session: ToolSession): void;
  read(): IShareSnapshot;
  subscribe(listener: (snapshot: IShareSnapshot) => void): () => void;
  stop(reference: IShareReference): IShareStop;
  dispose(): void;
}
