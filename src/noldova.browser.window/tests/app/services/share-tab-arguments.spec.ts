/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { ShareTabArguments } from "../../../src/app/services/share-tab-arguments.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("ShareTabArguments", () => {
  it("reads the tab row's page and the app's session and agent, with or without the module's page document named", () => {
    const shared: JsonValue = { instance: INSTANCE, session: "s".repeat(256), agentName: "a".repeat(80) };

    expect([ShareTabArguments.read(shared), ShareTabArguments.read({ document: "browser.page", instance: INSTANCE, session: "session-1", agentName: "" })]
      .map(t => t?.toJson())).toEqual([shared, { instance: INSTANCE, session: "session-1", agentName: "" }]);
    expect([ShareTabArguments.readInstance({ instance: INSTANCE }), ShareTabArguments.readInstance({ document: "browser.page", instance: INSTANCE })])
      .toEqual([INSTANCE, INSTANCE]);
  });

  it.each<JsonValue>([
    null,
    [],
    { document: "notes.note", instance: INSTANCE, session: "session-1", agentName: "Scout" },
    { instance: "page", session: "session-1", agentName: "Scout" },
    { instance: 1, session: "session-1", agentName: "Scout" },
    { instance: INSTANCE, session: "", agentName: "Scout" },
    { instance: INSTANCE, session: "s".repeat(257), agentName: "Scout" },
    { instance: INSTANCE, agentName: "Scout" },
    { instance: INSTANCE, session: "session-1", agentName: "a".repeat(81) },
    { instance: INSTANCE, session: "session-1" }
  ])("reads no share from %j", commandArguments => {
    expect(ShareTabArguments.read(commandArguments)).toBeNull();
  });

  it.each<JsonValue>([null, { document: "notes.note", instance: INSTANCE }, { instance: "page" }, {}])("reads no shared page from %j", commandArguments => {
    expect(ShareTabArguments.readInstance(commandArguments)).toBeNull();
  });
});
