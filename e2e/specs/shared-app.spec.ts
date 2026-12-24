/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { JsonReader } from "@noldova/context.json";
import { expect, test } from "playwright/test";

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

test("tests that share an app get a new one after a failed test, which attaches its logs", () => {
  const run = spawnSync(process.execPath, [fileURLToPath(PLAYWRIGHT), "test", "--config", fileURLToPath(CONFIG)], { encoding: "utf8", maxBuffer: REPORT_BYTES });
  const report = JsonReader.parse(run.stdout);
  const ends = report.readObjectArray("suites").flatMap(t => t.readObjectArray("specs")).map(endOf);
  const [first, second, third, fourth] = ends.map(t => t.folder);

  expect(ends.map(t => `${t.title}: ${t.status}`), run.stderr).toEqual(["first: passed", "second, which fails: failed", "third: passed", "fourth: passed"]);
  expect(report.readObjectArray("errors"), "An app didn't quit, or sent a request as it did.").toEqual([]);
  expect(first, "The first test names no app folder.").not.toBe("");
  expect(second, "The second test didn't get the first one's app.").toBe(first);
  expect(third, "The test after the failed one got the failed one's app.").not.toBe(second);
  expect(fourth, "The fourth test didn't get the third one's app.").toBe(third);
  expect(ends[1]?.attachments).toEqual(expect.arrayContaining(["requests.log", "proxy.log", "views.log", "main-process-output.txt"]));
});
