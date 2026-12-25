/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { JsonReader } from "@noldova/context.json";

import { AppPreparation } from "./fixtures/app-preparation.ts";
import { PlainIcons } from "./fixtures/icons/plain-icons.ts";
import { TestAppLayout } from "./fixtures/test-app-layout.ts";

class FixtureAppDoubles {
  private static readonly MODULES_FOLDER: string = path.join(TestAppLayout.APP_FOLDER, "src", "modules");
  private static readonly WEB_VIEWS_DECLARATION: string = "webViews.json";

  public static async completeAsync(version: string): Promise<void> {
    await PlainIcons.writeAsync(path.join(TestAppLayout.APP_FOLDER, "assets", "icons"));
    await copyFile(path.join(TestAppLayout.REPOSITORY_ROOT, "src", "noldova.browser", FixtureAppDoubles.WEB_VIEWS_DECLARATION),
      path.join(FixtureAppDoubles.MODULES_FOLDER, "relay-double", FixtureAppDoubles.WEB_VIEWS_DECLARATION));
    const file = path.join(FixtureAppDoubles.MODULES_FOLDER, "agent-double", "module.json");
    const declaration = JsonReader.parse(await readFile(file, "utf8")).toJson();
    await writeFile(file, `${JSON.stringify({ ...declaration, dependencies: { browser: version } }, null, 2)}\n`);
  }
}

await AppPreparation.runAsync(TestAppLayout.TEMPLATE_FOLDER, TestAppLayout.APP_FOLDER, [["run", "install:app"], ["run", "build:app"], ["run", "desktop-tools", "--", "help"]],
  t => FixtureAppDoubles.completeAsync(t));
