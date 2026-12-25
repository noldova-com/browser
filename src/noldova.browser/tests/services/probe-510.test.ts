import { type ChildProcess, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";

import { HistoryRequest } from "@noldova/browser.protocol";
import { FakeModuleLog } from "@noldova/desktop.runtime/testing";
import { describe, expect, it } from "vitest";

import { Visit } from "../../src/models/visit.ts";
import { History } from "../../src/services/history.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

const writer = "const fs=require('node:fs');const f=process.argv[1]+'/probe-load-'+process.pid;const d=fs.openSync(f,'w');const b=Buffer.alloc(16*1024*1024,1);" +
  "process.on('SIGTERM',()=>{fs.closeSync(d);fs.rmSync(f);process.exit()});let i=0;const go=()=>{fs.writeSync(d,b,0,b.length,(i++%32)*b.length);fs.fsyncSync(d);setImmediate(go)};go();";
const calls: [string, number][] = [];
const timed = (target: any, key: string, name: (values: any[]) => string): void => {
  const old = target[key];
  target[key] = function (this: any, ...values: any[]): unknown {
    const start = performance.now();
    try {
      return old.apply(this, values);
    }
    finally {
      calls.push([name(values), performance.now() - start]);
    }
  };
};
timed(Atomics, "wait", t => `Atomics.wait(limit ${String(t[3])})`);
timed(DatabaseSync.prototype, "exec", t => `exec ${String(t[0]).slice(0, 50)}`);
timed(DatabaseSync.prototype, "close", () => "close");
const statement: any = Object.getPrototypeOf(new DatabaseSync(":memory:").prepare("SELECT 1"));
for (const key of ["run", "get", "all"]) {
  const old = statement[key];
  statement[key] = function (this: any, ...values: any[]): unknown {
    const start = performance.now();
    try {
      return old.apply(this, values);
    }
    finally {
      calls.push([`${key} ${String(this.sourceSQL).slice(0, 50)}`, performance.now() - start]);
    }
  };
}
const visit = (url: string): Visit => {
  const read = Visit.read(url, Date.now());
  if (read === null)
    throw new Error("visit");
  return read;
};
const line = (name: string, all: number[]): string => {
  const s = [...all].sort((a, b) => a - b);
  const at = (p: number): string => (s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0).toFixed(1);
  return `PROBE   ${name}: median ${at(0.5)}, p95 ${at(0.95)}, max ${at(1)} ms (${s.length})`;
};

async function measureAsync(name: string, count: number, writers: number): Promise<void> {
  const load: ChildProcess[] = Array.from({ length: writers }, () => spawn(process.execPath, ["-e", writer, tmpdir()], { stdio: "ignore" }));
  await new Promise(t => setTimeout(t, writers > 0 ? 2000 : 0));
  const steps = new Map<string, number[]>();
  const kinds = new Map<string, number[]>();
  const add = (map: Map<string, number[]>, key: string, value: number): void => {
    map.set(key, [...map.get(key) ?? [], value]);
  };
  const started = performance.now();
  for (let i = 0; i < count && performance.now() - started < 240_000; i++) {
    const folder = await TemporaryFolder.createAsync();
    const log = new FakeModuleLog();
    log.answer("write", () => undefined);
    calls.length = 0;
    const marks: [string, number][] = [];
    let last = performance.now();
    const begin = last;
    const mark = (key: string): void => {
      const now = performance.now();
      marks.push([key, now - last]);
      last = now;
    };
    const create = (): History => new History(folder.path, () => true, () => undefined, log);
    const listAsync = async (h: History): Promise<number> => (await h.listAsync(new HistoryRequest("", null))).visits.length;
    let history = create();
    await listAsync(history);
    mark("1 open a new file");
    history.add(visit("https://example.com/a"), true);
    history.name(visit("https://example.com/a"), "Garden");
    history.name(visit("https://example.com/a"), "Garden");
    history.writeIcon("example.com", "data:image/png;base64,iVBORw0KGgo=");
    history.move(visit("https://example.com/a"), visit("https://example.com/b"));
    await listAsync(history);
    mark("2 save five changes");
    history[Symbol.dispose]();
    mark("3 close");
    history = create();
    expect(await listAsync(history)).toBe(1);
    mark("4 open again");
    await history.suggestAsync("exam");
    mark("5 suggest");
    history[Symbol.dispose]();
    mark("6 close again");
    const total = performance.now() - begin;
    add(steps, "0 all", total);
    for (const [key, value] of marks)
      add(steps, key, value);
    for (const [key, value] of calls)
      add(kinds, key, value);
    if (total > 1500)
      console.log(`PROBE slow ${name} ${i}: ${total.toFixed(0)} ms; ${marks.map(t => `${t[0]} ${t[1].toFixed(0)}`).join("; ")}; ` +
        [...calls].sort((a, b) => b[1] - a[1]).slice(0, 6).map(t => `${t[0]} ${t[1].toFixed(0)}`).join(" | "));
    await folder[Symbol.asyncDispose]();
  }
  for (const child of load)
    child.kill("SIGTERM");
  const text = [`PROBE ${name}, ${writers} writers`, ...[...steps].sort((a, b) => a[0].localeCompare(b[0])).map(t => line(t[0], t[1])),
    "PROBE  the slowest calls", ...[...kinds].sort((a, b) => Math.max(...b[1]) - Math.max(...a[1])).slice(0, 10).map(t => line(t[0], t[1]))];
  console.log(text.join("\n"));
}

describe("probe 510", () => {
  it("times the steps on a quiet disk", async () => {
    await measureAsync("quiet", 200, 0);
  }, 600_000);

  it.skipIf(process.env["GITHUB_ACTIONS"] === undefined)("times the steps on a busy disk", async () => {
    await measureAsync("busy", 200, 2);
    await measureAsync("very busy", 200, 8);
  }, 900_000);
});
