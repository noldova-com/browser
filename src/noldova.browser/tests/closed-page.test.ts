/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, PermissionDecision, RequestContext, type ToolFailure, type ToolResult, type ToolSession } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { RuntimePart } from "../src/runtime-part.ts";
import type { JsonObject, JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { MemoryRememberedPermissions } from "./fixtures/memory-remembered-permissions.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { PermissionAnswers } from "./fixtures/permission-answers.fixture.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const VIEW: string = "view-1";
const URL_NEW: string = "https://new.example/";
const FRAME: JsonValue = { frameTree: { frame: { id: "F1", loaderId: "L1", url: "https://shop.test/", securityOrigin: "https://shop.test" } } };
const CLOSED: JsonObject = { isFailure: true, code: "Unavailable", moduleCode: "browser.pageClosed", message: "The page was closed during the call." };

// A tool that acts on a page, with the input of a call.
class ToolCase {
  public readonly tool: string;
  public readonly input: JsonObject;

  public constructor(tool: string, input: JsonObject = {}) {
    this.tool = tool;
    this.input = input;
  }
}

// A way a page closes: the person closes its tab, which makes the window forget the page, or its view closes, as with its panel, the page
// it is part of or its whole window.
class CloseWay {
  public readonly name: string;
  public readonly closeAsync: (context: BrowserContext) => Promise<void>;

  public static readonly all: readonly CloseWay[] = [
    new CloseWay("its tab", t => CloseWay.forgetAsync(t)),
    new CloseWay("its view", async t => t.views.close(VIEW))
  ];

  private constructor(name: string, closeAsync: (context: BrowserContext) => Promise<void>) {
    this.name = name;
    this.closeAsync = closeAsync;
  }

  private static async forgetAsync(context: BrowserContext): Promise<void> {
    const handler: IMethodHandler | undefined = context.methods.get(BrowserMethods.forgetPage);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${BrowserMethods.forgetPage} the part registered`);
    await handler.handleAsync(new RequestContext(ShellClients.mainProcess, { instance: INSTANCE }, new AbortController().signal, 1, 1));
  }
}

const TOOLS: readonly ToolCase[] = [
  new ToolCase("browser_navigate", { url: URL_NEW }), new ToolCase("browser_snapshot"), new ToolCase("browser_click", { reference: "e1" }),
  new ToolCase("browser_type", { reference: "e1", text: "Tea" }), new ToolCase("browser_press_key", { key: "Enter" }), new ToolCase("browser_screenshot"),
  new ToolCase("browser_console"), new ToolCase("browser_wait_for", { text: "Paid", timeoutMilliseconds: 30_000 })
];

describe("A page that closes during a call", () => {
  let context: BrowserContext;
  let answers: PermissionAnswers;
  let session: ToolSession;
  let part: RuntimePart;

  beforeEach(async () => {
    const surface: ScriptedViews = new ScriptedViews([VIEW]);
    surface.instances.set(VIEW, INSTANCE);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", FRAME);
    surface.answer("Page.getNavigationHistory", { currentIndex: 0, entries: [{ url: "https://shop.test/", title: "Shop" }] });
    context = new BrowserContext(surface);
    answers = new PermissionAnswers();
    context.center.open(new MemoryRememberedPermissions());
    context.center.registerAnswerer("permissions", answers, context.log);
    part = new RuntimePart();
    await part.activateAsync(context);
    session = context.tools.openSession("conversation-1", { page: INSTANCE, profileKey: "workspace-1", agentName: "Scout" });
  });

  afterEach(() => part.deactivateAsync());

  // The engine never answers the page's calls, not even as its view closes, so only the close itself can end one.
  // Resolves with the given call from now on.
  function silence(calls: number = 1): Promise<void> {
    const reached: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    let count: number = 0;
    context.views.relay.answer("sendAsync", () => {
      count += 1;
      if (count === calls)
        reached.resolve();
      return new Promise<JsonValue>(() => undefined);
    });
    return reached.promise;
  }

  // Waits until the call got there, then one turn of the event loop more, so everything that needs no answer from the page has happened.
  async function untilAsync(reached: Promise<void>): Promise<void> {
    await reached;
    await new Promise<void>(resolve => setImmediate(resolve));
  }

  describe.each(CloseWay.all)("with $name", ({ closeAsync }) => {
    it.each(TOOLS)("ends $tool at once, before the page answered anything", async ({ tool, input }) => {
      const sent: Promise<void> = silence();
      const calling: Promise<ToolResult | ToolFailure> = session.callAsync(tool, input);
      await untilAsync(sent);

      await closeAsync(context);

      expect(await calling).toMatchObject(CLOSED);
    });

    it("ends a navigation at once while its permission card waits, and takes the card away, though nobody answers it", async () => {
      const calling: Promise<ToolResult | ToolFailure> = session.callAsync("browser_navigate", { url: URL_NEW });
      await answers.raised;

      await closeAsync(context);

      expect(await calling).toMatchObject(CLOSED);
      expect(context.views.navigations).toEqual([]);
      expect(answers.pending).toEqual([]);
    });

    it("ends a navigation at once while its page loads, as uncertain, saying that the page closed", async () => {
      answers.automaticDecision = PermissionDecision.AllowedAlways;
      const loading: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      context.views.afterNavigation = () => loading.resolve();
      const calling: Promise<ToolResult | ToolFailure> = session.callAsync("browser_navigate", { url: URL_NEW });
      await untilAsync(loading.promise);

      await closeAsync(context);

      expect(await calling).toMatchObject({ isFailure: true, code: "OutcomeUncertain",
        message: expect.stringContaining("(browser.pageClosed) after its input may have been sent: The page was closed during the call.") });
    });

    it("ends a wait for a text at once while the page shows nothing new", async () => {
      context.views.answer("Accessibility.getFullAXTree", { nodes: [{ nodeId: "1", role: { value: "RootWebArea" }, name: { value: "Shop" } }] });
      const watching: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      context.views.answerWith("Runtime.addBinding", () => {
        watching.resolve();
        return {};
      });
      const calling: Promise<ToolResult | ToolFailure> = session.callAsync("browser_wait_for", { text: "Paid", timeoutMilliseconds: 30_000 });
      await untilAsync(watching.promise);

      await closeAsync(context);

      expect(await calling).toMatchObject(CLOSED);
    });
  });

  it("ends a call that waited for its turn on the page too, and leaves another page's call alone", async () => {
    void silence();
    context.views.instances.set("view-2", "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d");
    context.views.open("view-2", "workspace-1");
    const other: ToolSession = context.tools.openSession("conversation-2", { page: "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", profileKey: "workspace-1", agentName: "Helper" });
    const sent: Promise<void> = silence(2);
    const calls: readonly Promise<ToolResult | ToolFailure>[] = [session.callAsync("browser_snapshot", {}), session.callAsync("browser_console", {})];
    let isOtherOver: boolean = false;
    const others: Promise<unknown> = other.callAsync("browser_snapshot", {}).then(() => isOtherOver = true);
    await untilAsync(sent);

    context.views.close(VIEW);
    const ended: readonly (ToolResult | ToolFailure)[] = await Promise.all(calls);
    const wasOtherOver: boolean = isOtherOver;
    other.end();
    await others;

    expect(ended).toEqual([expect.objectContaining(CLOSED), expect.objectContaining(CLOSED)]);
    expect(wasOtherOver).toBe(false);
  });

  it("answers a call that begins after the page closed as before, that the page isn't open", async () => {
    context.views.close(VIEW);

    expect(await session.callAsync("browser_snapshot", {})).toMatchObject({ isFailure: true, code: "Unavailable", moduleCode: "browser.viewClosed" });
  });
});
