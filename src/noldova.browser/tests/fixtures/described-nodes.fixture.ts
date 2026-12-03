/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "../../src/types/json-value.ts";

// Nodes as the browser describes them through shadow roots: an element and a shadow root, each with its children.
export class DescribedNodesFixture {
  public static element(id: number, localName: string, children: readonly JsonObject[] = [], shadowRoots: readonly JsonObject[] = []): JsonObject {
    return { backendNodeId: id, nodeType: 1, localName, children: [...children], shadowRoots: [...shadowRoots] };
  }

  public static root(id: number, type: string, children: readonly JsonObject[] = []): JsonObject {
    return { backendNodeId: id, nodeType: 11, shadowRootType: type, children: [...children] };
  }
}
