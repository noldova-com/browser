/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWebViewRelay, WebViewProtocolEvent } from "@noldova/desktop.runtime";

import type { ConsoleEvent } from "../models/console-event.ts";
import { ConsoleRead } from "../models/console-read.ts";
import { ConsoleRing } from "../models/console-ring.ts";
import { Resources } from "../resources.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";
import { ConsoleEventsReader } from "./console-events.reader.ts";
import { JsonShapes } from "./json-shapes.ts";
import { PageOrigin } from "./page-origin.ts";

export class ConsoleBuffers {
  private readonly relay: IWebViewRelay;
  private readonly rings: Map<string, ConsoleRing> = new Map<string, ConsoleRing>();
  private readonly stops: Map<string, () => void> = new Map<string, () => void>();
  // The origin of each script context of each view, by its id, which names the frame that wrote an entry.
  private readonly contexts: Map<string, Map<number, string>> = new Map<string, Map<number, string>>();

  public constructor(relay: IWebViewRelay) {
    this.relay = relay;
  }

  public start(viewId: string, origin: string): void {
    if (this.stops.has(viewId))
      return;
    const paused: ConsoleRing | undefined = this.rings.get(viewId);
    paused?.resume(origin);
    const ring: ConsoleRing = paused ?? new ConsoleRing(origin);
    this.rings.set(viewId, ring);
    const contexts: Map<number, string> = new Map<number, string>();
    this.contexts.set(viewId, contexts);
    this.stops.set(viewId, this.relay.onProtocolEvent(viewId, (event: WebViewProtocolEvent) => {
      ConsoleBuffers.track(contexts, event.method, event.params);
      const heard: ConsoleEvent | null = ConsoleEventsReader.read(event.method, event.params);
      if (heard !== null)
        heard.addTo(ring, contexts);
    }));
  }

  public read(viewId: string, cursor: number): ConsoleRead {
    const ring: ConsoleRing | undefined = this.rings.get(viewId);
    if (ring === undefined)
      return new ConsoleRead([], 0, 0, false);
    return ring.read(cursor);
  }

  public pause(viewId: string): void {
    this.stops.get(viewId)?.();
    this.stops.delete(viewId);
  }

  public close(viewId: string): void {
    this.pause(viewId);
    this.rings.delete(viewId);
    this.contexts.delete(viewId);
  }

  private static track(contexts: Map<number, string>, method: string, params: JsonObject): void {
    if (method === Resources.executionContextsClearedEvent) {
      contexts.clear();
      return;
    }
    if (method === Resources.executionContextDestroyedEvent) {
      const destroyed = params[Resources.executionContextIdField];
      if (typeof destroyed === "number")
        contexts.delete(destroyed);
      return;
    }
    const context: JsonValue | undefined = params[Resources.contextField];
    const id: JsonValue | undefined = JsonShapes.isObject(context) ? context[Resources.idField] : undefined;
    const origin: JsonValue | undefined = JsonShapes.isObject(context) ? context[Resources.originField] : undefined;
    if (method === Resources.executionContextCreatedEvent && typeof id === "number")
      contexts.set(id, typeof origin === "string" ? ConsoleBuffers.frameOriginOf(origin) : Resources.unknownFrameOrigin);
  }

  // A context with an opaque origin may be a sandboxed frame of another site, loaded with the person's cookies there, and its context
  // doesn't say which site, so it counts as one the buffer can't place.
  private static frameOriginOf(origin: string): string {
    const known: string = PageOrigin.of(origin);
    return known === Resources.opaquePageOrigin ? Resources.unknownFrameOrigin : known;
  }
}
