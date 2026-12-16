/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FilterNames } from "./filter-names.ts";

// What an update stores: the engine's bytes after the names its hiding rules go by, which only the thread that reads the lists collects.
export class CompiledFilters {
  private static readonly LENGTH_BYTES: number = 4;
  public readonly names: FilterNames;
  public readonly engine: Uint8Array;

  public constructor(names: FilterNames, engine: Uint8Array) {
    this.names = names;
    this.engine = engine;
  }

  // The engine reads its bytes from the start of a buffer, so it gets one of its own.
  public static read(bytes: Uint8Array): CompiledFilters {
    const start: number = CompiledFilters.LENGTH_BYTES + new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
    const { classes, ids }: FilterNames = JSON.parse(new TextDecoder().decode(bytes.subarray(CompiledFilters.LENGTH_BYTES, start)));
    return new CompiledFilters(new FilterNames(classes, ids), new Uint8Array(bytes.subarray(start)));
  }

  public toBytes(): Uint8Array {
    const names: Uint8Array = new TextEncoder().encode(JSON.stringify(this.names));
    const bytes: Uint8Array = new Uint8Array(CompiledFilters.LENGTH_BYTES + names.length + this.engine.length);
    new DataView(bytes.buffer).setUint32(0, names.length);
    bytes.set(names, CompiledFilters.LENGTH_BYTES);
    bytes.set(this.engine, CompiledFilters.LENGTH_BYTES + names.length);
    return bytes;
  }
}
