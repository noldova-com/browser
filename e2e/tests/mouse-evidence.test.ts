/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MouseEvidence } from "../fixtures/mouse-evidence.ts";

const attach = vi.fn<(name: string, options?: { readonly body?: string | Buffer; readonly path?: string }) => Promise<void>>();
const info = { attach, outputPath: (name: string): string => `results/${name}` };
const input = { readFrontAsync: vi.fn<() => Promise<string>>(), takePictureAsync: vi.fn<(file: string) => Promise<void>>() };
const takeAppPictureAsync = vi.fn<(file: string) => Promise<void>>();

function attached(): readonly (readonly [string, unknown])[] {
  return attach.mock.calls.map(([name, options]) => [name, options?.path ?? options?.body]);
}

describe("what the system's mouse met", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    input.readFrontAsync.mockResolvedValue("Terminal");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([["github-hosted", 1, 0], ["self-hosted", 0, 1], [undefined, 0, 1]])("shows the whole screen only on a hosted machine, and the app's window elsewhere: %s", async (environment, screens, windows) => {
    vi.stubEnv("GITHUB_ACTIONS", "true");
    vi.stubEnv("RUNNER_ENVIRONMENT", environment);

    await MouseEvidence.attachAsync(info, input, takeAppPictureAsync);

    expect(input.takePictureAsync).toHaveBeenCalledTimes(screens);
    expect(takeAppPictureAsync).toHaveBeenCalledTimes(windows);
    expect(attached()).toEqual([["seen.png", "results/seen.png"], ["in-front.txt", "Terminal"]]);
  });

  it("keeps the program in front when the picture fails, and says why there is none", async () => {
    vi.stubEnv("RUNNER_ENVIRONMENT", undefined);
    takeAppPictureAsync.mockRejectedValue(new Error("the window is gone"));

    await MouseEvidence.attachAsync(info, input, takeAppPictureAsync);

    expect(attached()).toEqual([["seen.txt", "not read: the window is gone"], ["in-front.txt", "Terminal"]]);
  });

  it("keeps the picture when the program in front can't be read", async () => {
    vi.stubEnv("RUNNER_ENVIRONMENT", undefined);
    input.readFrontAsync.mockRejectedValue(new Error("no answer"));

    await MouseEvidence.attachAsync(info, input, takeAppPictureAsync);

    expect(attached()).toEqual([["seen.png", "results/seen.png"], ["in-front.txt", "not read: no answer"]]);
  });
});
