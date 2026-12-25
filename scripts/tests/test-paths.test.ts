/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TestPaths } from "../services/test-paths.ts";

describe("TestPaths", () => {
  const files = [
    "src/noldova.browser/tests/services/pages.test.ts",
    "src/noldova.browser/tests/fixtures/pages.fixture.ts",
    "e2e/tests/server.test.ts",
    "scripts/tests/peer-move.test.ts",
    "src/noldova.browser.window/tests/app/services/pages.spec.ts",
    "src/noldova.browser.window/tests/app/components/page.look.ts"
  ];
  let root = "";

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), "test-paths-"));
    for (const file of files) {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await writeFile(path.join(root, file), "");
    }
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("finds nothing to refuse in whole files, folders, globs, parts of a package test's path, and a line", () => {
    const paths = [
      "src/noldova.browser.window/tests/app/services/pages.spec.ts",
      "src/noldova.browser.window/tests/app/services",
      "src/noldova.browser.window/tests/app/services/",
      "src/noldova.browser.window/tests/**/pages.spec.ts",
      "src/noldova.browser.window/tests/app/components/page.look.ts",
      "src/noldova.browser/tests/services/pages",
      "./e2e/tests/server.test.ts",
      "scripts/tests/Peer-Move",
      "src/noldova.browser/tests/services/pages.test.ts:12",
      path.join(root, "e2e", "tests", "server.test.ts").replaceAll("\\", "/")
    ];

    expect(new TestPaths(root).findUnmatched(paths)).toEqual([]);
  });

  it("names each path that no test file matches, beside one that does", () => {
    const unmatched = [
      "src/noldova.browser.window/tests/app/services/pages",
      "src/noldova.browser.window/tests/app/service",
      "src/noldova.browser.window/tests/app/components/page.spec.ts",
      "src/noldova.browser.window/tests/app/components/other.look.ts",
      "src/noldova.browser/tests/fixtures/pages.fixture.ts",
      "documents"
    ];

    expect(new TestPaths(root).findUnmatched(["src/noldova.browser/tests/services/pages.test.ts", ...unmatched])).toEqual(unmatched);
  });
});
