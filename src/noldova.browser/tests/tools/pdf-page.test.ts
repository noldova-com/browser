/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolResult } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PagePdfException } from "../../src/exceptions/page-pdf.exception.ts";
import type { IBrowserTool } from "../../src/interfaces/i-browser-tool.ts";
import { ClickTool } from "../../src/tools/click.tool.ts";
import { NavigateTool } from "../../src/tools/navigate.tool.ts";
import { PressKeyTool } from "../../src/tools/press-key.tool.ts";
import { ScreenshotTool } from "../../src/tools/screenshot.tool.ts";
import { SnapshotTool } from "../../src/tools/snapshot.tool.ts";
import { TypeTool } from "../../src/tools/type.tool.ts";
import { WaitForTool } from "../../src/tools/wait-for.tool.ts";
import type { JsonObject } from "../../src/types/json-value.ts";
import { CallFailures } from "../fixtures/call-failures.fixture.ts";
import { ToolBench } from "../fixtures/tool-bench.fixture.ts";

// A call of a tool that reads the page or acts in it.
class PageCall {
  public readonly tool: string;
  public readonly make: (bench: ToolBench) => IBrowserTool;
  public readonly input: JsonObject;

  public constructor(tool: string, make: (bench: ToolBench) => IBrowserTool, input: JsonObject) {
    this.tool = tool;
    this.make = make;
    this.input = input;
  }
}

describe("a page that is a PDF", () => {
  const ADDRESS: string = "https://docs.example/plan.pdf";
  const NOTE: string = "This page is a PDF, and you can't read it here or download it from this tab. Ask the person for what you need from it.";
  let bench: ToolBench;

  afterEach(() => {
    bench[Symbol.dispose]();
  });

  beforeEach(() => {
    bench = new ToolBench();
    bench.keep("workspace-1", ["https://docs.example"]);
    bench.surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url: ADDRESS, securityOrigin: "https://docs.example", mimeType: "application/pdf" } } });
    bench.surface.acknowledge("Page.enable");
  });

  it.each([
    new PageCall("snapshot", t => new SnapshotTool(t.kit), {}),
    new PageCall("screenshot", t => new ScreenshotTool(t.kit), {}),
    new PageCall("click", t => new ClickTool(t.kit), { reference: "e1" }),
    new PageCall("type", t => new TypeTool(t.kit), { reference: "e1", text: "plan" }),
    new PageCall("key press", t => new PressKeyTool(t.kit), { key: "Enter" }),
    new PageCall("wait for a text", t => new WaitForTool(t.kit), { text: "Plan", timeoutMilliseconds: 300 })
  ])("fails a $tool with what the page is, and does nothing there", async (row: PageCall) => {
    await CallFailures.expectAsync(bench.runAsync(row.make(bench), bench.call(row.input)), PagePdfException, { reason: "Refused", moduleCode: "browser.pagePdf" });

    expect([bench.sendingMarks, new Set(bench.methods)]).toEqual([0, new Set(["Page.getFrameTree"])]);
  });

  it("is where a navigation lands, whose result says what the page is after its address", async () => {
    bench.surface.answer("Page.getNavigationHistory", { currentIndex: 0, entries: [{ url: ADDRESS, title: "" }] });
    bench.surface.answer("Accessibility.getFullAXTree", { nodes: [{ nodeId: "1", role: { value: "RootWebArea" }, name: { value: "" } }] });
    bench.surface.afterNavigation = (viewId: string): void => {
      bench.surface.emitProtocolEvent(viewId, "Page.frameStartedNavigating", { frameId: "F1", loaderId: "L1", navigationType: "differentDocument" });
      bench.surface.emitProtocolEvent(viewId, "Page.frameNavigated", { frame: { id: "F1", loaderId: "L1" } });
      bench.surface.emitProtocolEvent(viewId, "Page.loadEventFired", { timestamp: 1 });
    };

    const result: ToolResult = await bench.runAsync(new NavigateTool(bench.kit), bench.call({ url: ADDRESS }));

    expect(result.content.slice(1).map(t => t.value)).toEqual([`URL: ${ADDRESS}\nTitle: `, NOTE]);
  });
});
