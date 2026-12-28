/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CheckSite } from "../packaged/check-site.ts";

describe("the package check", () => {
  let site: CheckSite;

  beforeAll(async () => {
    site = await CheckSite.startAsync("rose.txt");
  });

  afterAll(async () => {
    await site.closeAsync();
  });

  it("serves its pages and its file, and nothing else", async () => {
    const page = await fetch(site.address("signin"));
    const file = await fetch(site.address("file"));
    const other = await fetch(site.address("toString"));

    expect([page.status, (await page.text()).includes("open('/account'")]).toEqual([200, true]);
    expect([await file.text(), file.headers.get("content-disposition")]).toEqual([CheckSite.FILE_TEXT, "attachment; filename=\"rose.txt\""]);
    expect(other.status).toBe(404);
  });

  it("hears what a page tells, also the second time a page shows", async () => {
    const second = site.waitAsync("first", "shown", 2);
    for (const x of [1, 2])
      await fetch(site.address("tell"), { method: "POST", body: JSON.stringify({ page: "first", kind: "shown", x, y: 3 }) });

    expect([(await site.waitAsync("first", "shown")).x, (await second).x]).toEqual([1, 2]);
  });

  it("stops waiting for a page after the given time, with what the server was asked for", async () => {
    await expect(site.waitAsync("started", "shown", 1, 1)).rejects.toThrow("/started didn't tell \"shown\" within 0.001 s.");
  });

  it("refuses to install the app and to take the mouse on a person's machine", async () => {
    const { CI: _, ...environment } = process.env;
    const run = promisify(execFile)(process.execPath, [path.join(import.meta.dirname, "..", "packaged", "check-package.ts")], { env: environment });

    await expect(run).rejects.toThrow("only on a CI machine that is thrown away");
  });
});
