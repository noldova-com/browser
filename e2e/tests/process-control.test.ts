/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { ProcessControl } from "../fixtures/process-control.ts";

describe("ProcessControl", () => {
  it("refuses every number that isn't one program's id, before any signal", () => {
    const kill = vi.spyOn(process, "kill").mockReturnValue(true);
    try {
      for (const processId of [0, 1, -1, -4_321, 1.5, Number.NaN, Number.POSITIVE_INFINITY])
        expect(() => { ProcessControl.stop(processId); }).toThrow(new RangeError(`${processId} isn't the id of a program that a test started.`));

      expect(kill).not.toHaveBeenCalled();
    }
    finally {
      kill.mockRestore();
    }
  });

  it("signals nothing for a file that is missing or empty, and refuses one with anything but an id", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "browser-process-"));
    const file = path.join(folder, "child.pid");
    const kill = vi.spyOn(process, "kill").mockReturnValue(true);
    try {
      ProcessControl.stopWritten(file);
      writeFileSync(file, "\n");
      ProcessControl.stopWritten(file);
      writeFileSync(file, "0\n");

      expect(() => { ProcessControl.stopWritten(file); }).toThrow(RangeError);
      expect(kill).not.toHaveBeenCalled();
    }
    finally {
      kill.mockRestore();
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("ends the program whose id the file holds", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "browser-process-"));
    const file = path.join(folder, "child.pid");
    const child = spawn(process.execPath, ["-e", "setInterval(() => undefined, 1000)"], { stdio: "ignore" });
    try {
      await once(child, "spawn");
      const exited = once(child, "exit");
      writeFileSync(file, `${child.pid}\n`);

      ProcessControl.stopWritten(file);

      const [code] = await exited;
      expect(code).not.toBe(0);
    }
    finally {
      child.kill("SIGKILL");
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
