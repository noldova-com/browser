/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewResourceType } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { FilterCompilationException } from "../../src/exceptions/filter-compilation.exception.ts";
import { FilterText } from "../../src/models/filter-text.ts";
import { FilterTexts } from "../../src/models/filter-texts.ts";
import { AdBlockEngine } from "../../src/services/ad-block-engine.ts";
import { FilterCompilation } from "../../src/services/filter-compilation.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";

describe("FilterCompilation", () => {
  it("reads the lists on a thread of its own", async () => {
    const bytes: Uint8Array = await FilterCompilation.runAsync(new FilterTexts([new FilterText("||ads.example^")], FilterServer.scriptlets), new AbortController().signal);

    expect(AdBlockEngine.read(bytes).blocks("https://ads.example/a.js", WebViewResourceType.Script, "https://news.example/")).toBe(true);
  });

  it("fails with the thread's own error, and when it is stopped", async () => {
    const closing: AbortController = new AbortController();

    await expect(FilterCompilation.runAsync(new FilterTexts([new FilterText("||ads.example^")], "{"), closing.signal)).rejects.toThrow(SyntaxError);
    const stopped: Promise<Uint8Array> = FilterCompilation.runAsync(new FilterTexts([new FilterText("||ads.example^")], FilterServer.scriptlets), closing.signal);
    closing.abort();
    await expect(stopped).rejects.toThrow(FilterCompilationException);
  });
});
