/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import MachineReporter from "../fixtures/machine-reporter.ts";

describe.skipIf(process.platform === "win32")("MachineReporter", () => {
  it("adds the machine's state to one file, each with its time", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "browser-reporter-"));
    const file = path.join(folder, "over", "time.txt");
    try {
      await MachineReporter.writeAsync(file);
      await MachineReporter.writeAsync(file);

      expect(readFileSync(file, "utf8").match(/^\d{4}-\d\d-\d\dT[\d:.]+Z\nload averages: /gmu)).toHaveLength(2);
    }
    finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
