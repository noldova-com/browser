/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ConsoleLevel } from "../enums/console-level.ts";
import { Resources } from "../resources.ts";
import { ConsoleEvent } from "./console-event.ts";
import type { ConsoleRing } from "./console-ring.ts";

export class ConsoleEntryEvent extends ConsoleEvent {
  public readonly level: ConsoleLevel;
  public readonly source: string;
  public readonly text: string;
  public readonly time: number;
  // The script context that wrote the entry; none for the engine's own.
  public readonly contextId: number | null;

  public constructor(level: ConsoleLevel, source: string, text: string, time: number, contextId: number | null = null) {
    super();
    this.level = level;
    this.source = source;
    this.text = text;
    this.time = time;
    this.contextId = contextId;
  }

  // A context the module never heard of is named apart, so a shared tab never takes its entry for one of an allowed site.
  public addTo(ring: ConsoleRing, contexts: ReadonlyMap<number, string> = new Map<number, string>()): void {
    const known: string | undefined = Object.isNull(this.contextId) ? undefined : contexts.get(this.contextId);
    const frameOrigin: string | null = Object.isNull(this.contextId) ? null : Object.isUndefined(known) ? Resources.unknownFrameOrigin : known;
    ring.add(this.level, ConsoleEvent.cut(this.source), ConsoleEvent.cut(this.text), this.time, frameOrigin);
  }
}
