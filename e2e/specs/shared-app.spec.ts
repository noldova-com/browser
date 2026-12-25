/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { JsonReader } from "@noldova/context.json";
import { expect, test } from "playwright/test";

import { SharedApp } from "../fixtures/shared-app.ts";
import { TestAppLayout } from "../fixtures/test-app-layout.ts";
import { TestApp } from "../fixtures/test-app.ts";

const PLAYWRIGHT = new URL("../../node_modules/playwright/cli.js", import.meta.url);
const CONFIG = new URL("../failing/playwright.config.ts", import.meta.url);
const REPORT_BYTES = 64 * 1024 * 1024;

class TestEnd {
  public readonly title: string;
  public readonly status: string;
  public readonly folder: string;
  public readonly attachments: readonly string[];

  public constructor(title: string, status: string, folder: string, attachments: readonly string[]) {
    this.title = title;
    this.status = status;
    this.folder = folder;
    this.attachments = attachments;
  }
}

function endOf(spec: JsonReader): TestEnd {
  const ran = spec.readObjectArray("tests").flatMap(t => t.readObjectArray("results").map(result => new TestEnd(spec.readString("title"), result.readString("status"),
    t.readObjectArray("annotations").filter(u => u.readString("type") === TestApp.FOLDERS_ANNOTATION).map(u => u.readString("description")).join(),
    result.readObjectArray("attachments").map(u => u.readString("name")))));
  expect(ran, `${spec.readString("title")} didn't run once.`).toHaveLength(1);
  return ran[0] ?? new TestEnd("", "", "", []);
}

function endsOf(report: JsonReader): readonly TestEnd[] {
  return report.readObjectArray("suites").flatMap(t => t.readObjectArray("specs")).map(endOf);
}

// The report of a run of one spec in ../failing, which has to fail.
function reportOf(spec: string): JsonReader {
  const run = spawnSync(process.execPath, [fileURLToPath(PLAYWRIGHT), "test", "--config", fileURLToPath(CONFIG), spec], { encoding: "utf8", maxBuffer: REPORT_BYTES });
  expect(run.status, `The run of ${spec} didn't fail: ${run.stderr}`).toBe(1);
  return JsonReader.parse(run.stdout);
}

test("tests that share an app get a new one after a failed test, which attaches its logs", () => {
  const report = reportOf("shared-app.spec.ts");
  const ends = endsOf(report);
  const [first, second, third, fourth] = ends.map(t => t.folder);

  expect(ends.map(t => `${t.title}: ${t.status}`)).toEqual(["first: passed", "second, which fails: failed", "third: passed", "fourth: passed"]);
  expect(report.readObjectArray("errors"), "An app didn't quit, or sent a request as it did.").toEqual([]);
  expect(first, "The first test names no app folder.").not.toBe("");
  expect(second, "The second test didn't get the first one's app.").toBe(first);
  expect(third, "The test after the failed one got the failed one's app.").not.toBe(second);
  expect(fourth, "The fourth test didn't get the third one's app.").toBe(third);
  expect(ends[1]?.attachments).toEqual(expect.arrayContaining(["requests.log", "proxy.log", "views.log", "main-process-output.txt"]));
});

test("what the first of the tests that share an app leaves behind fails the run as the app quits after the last, naming them all", () => {
  const report = reportOf("shared-app-leftover.spec.ts");

  expect(endsOf(report).map(t => `${t.title}: ${t.status}`)).toEqual(["first, which leaves a request behind: passed", "second: passed", "third: passed"]);
  expect(report.readObjectArray("errors").map(t => t.readString("message")).join("\n"))
    .toMatch(/didn't quit cleanly after its 3 tests, in this order: first, which leaves a request behind, second, third\. .+ GET \/left/u);
});

test("a shared app that stops answering attaches its logs to the test, and leaves them in the report folder when it fails to close", async ({}, testInfo) => {
  const shared = await SharedApp.createAsync();
  const app = await shared.startAsync(testInfo);
  await app.endAsync();

  await expect(shared.startAsync(testInfo), "An app that ended counted as started.").rejects.toThrow();
  expect(testInfo.attachments.map(t => t.name)).toEqual(expect.arrayContaining(["views.log", "main-process-output.txt"]));

  await fetch(`${shared.proxy.address}/late`).catch(() => undefined);
  await expect(shared.closeAsync(), "A shared app that failed closed without an error.").rejects.toThrow();
  const folder = path.join(TestAppLayout.REPORT_FOLDER, path.basename(path.dirname(app.deviceDirectory)));
  expect(await readdir(folder)).toEqual(expect.arrayContaining(["main-process-output.txt", SharedApp.REQUESTS_LOG, SharedApp.PROXY_LOG]));
  expect(await readFile(path.join(folder, SharedApp.PROXY_LOG), "utf8")).toContain("GET /late");
});
