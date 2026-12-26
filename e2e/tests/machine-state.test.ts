/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MachineState } from "../fixtures/machine-state.ts";
import { ProcessControl } from "../fixtures/process-control.ts";

describe.skipIf(process.platform === "win32")("MachineState", () => {
  it("lists the load, the memory, the swap, how long a small write to the disk took and the ten busiest programs", async () => {
    const lines = (await MachineState.readAsync()).split("\n");

    expect(lines[0]).toMatch(/^load averages: \d+\.\d\d, \d+\.\d\d, \d+\.\d\d on \d+ processors$/u);
    expect(lines[1]).toMatch(/^memory: \d+ MB free of \d+ MB$/u);
    expect(lines[2]).toMatch(process.platform === "darwin"
      ? /^swap: vm\.swapusage: total = .+ used = .+ free = .+; kern\.memorystatus_vm_pressure_level: \d$/u
      : /^swap: SwapCached: .+; SwapTotal: .+; SwapFree: .+$/u);
    expect(lines[3]).toMatch(/^disk: 4 KB written and synced in \d+\.\d ms$/u);
    expect(lines[4]).toBe(`busiest programs (${MachineState.HEADER}):`);
    expect(lines.slice(5).map(t => /^\d+ \d+ [\d.]+ [\d:.-]+ [\d:-]+ \d+ [^/]/u.test(t))).toEqual(Array.from({ length: 10 }, () => true));
  });

  it("leaves nothing of its write on the disk, and says why it couldn't write", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "browser-machine-"));
    try {
      await MachineState.writeAsync(folder);

      expect(readdirSync(folder)).toEqual([]);
      expect(await MachineState.diskAsync(MachineState.writeAsync(path.join(folder, "none")), 10_000)).toMatch(/^not read: ENOENT: /u);
    }
    finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("says that a write still runs at the limit, and doesn't wait for it", async () => {
    expect(await MachineState.diskAsync(Promise.withResolvers<void>().promise, 20)).toBe("4 KB not written and synced within 20 ms");
  });

  it("puts the busiest program first and names each without its folder", () => {
    const listing = ["    1     0   0.4   0:07.61 01-02:03:04  12288 launchd", "  310     1 187.5  12:41.02       21:07 921600 mds_stores",
      "  311   310  42.0   0:02.10       00:09   1024 /opt/tools/Electron Helper ", ""].join("\n");

    expect(MachineState.busiestOf(listing, "darwin").split("\n"))
      .toEqual(["310 1 187.5 12:41.02 21:07 900 mds_stores", "311 310 42.0 0:02.10 00:09 1 Electron Helper", "1 0 0.4 0:07.61 01-02:03:04 12 launchd"]);
  });

  it("names a Linux program by its first word, as npm puts its arguments into its name there, and keeps the slash of a kernel thread's name", () => {
    const listing = ["  70 1 5.0 00:00:02 00:21 2048 npm run test:e2", "  71 70 1.5 00:00:01 00:20 1024 node-MainThread",
      "  72 1 0.3 00:00:00 00:20 1024 /opt/tools/run --key", "  15 2 0.2 00:00:09 01:00 0 ksoftirqd/0", "   2 0 0.1 00:00:00 01:00 0 kthreadd"].join("\n");

    expect(MachineState.busiestOf(listing, "linux").split("\n"))
      .toEqual(["70 1 5.0 00:00:02 00:21 2 npm", "71 70 1.5 00:00:01 00:20 1 node-MainThread", "72 1 0.3 00:00:00 00:20 1 run",
        "15 2 0.2 00:00:09 01:00 0 ksoftirqd/0", "2 0 0.1 00:00:00 01:00 0 kthreadd"]);
  });

  it("says why it couldn't list the programs, and keeps the rest", async () => {
    const lines = (await MachineState.readAsync("trb-no-such-ps")).split("\n");

    expect([lines[1]?.startsWith("memory: "), lines.at(-1)]).toEqual([true, "not read: spawn trb-no-such-ps ENOENT"]);
  });

  it("stops a listing that hangs at its limit, even one whose child holds its output open", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "browser-machine-"));
    const hanging = path.join(folder, "hanging-ps");
    const file = path.join(folder, "child.pid");
    try {
      writeFileSync(hanging, `#!/bin/sh\nsleep 600 &\necho $! > "${file}"\nexec sleep 600\n`, { mode: 0o755 });

      const lines = (await MachineState.readAsync(hanging, 400)).split("\n");
      ProcessControl.stopWritten(file);

      expect(lines.at(-1)).toBe("not read: hanging-ps ran past its 400 ms and was stopped.");
    }
    finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
