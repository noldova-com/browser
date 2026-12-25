/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { JsonReader } from "@noldova/context.json";

import { AppLayout } from "./app-layout.ts";
import { AppPreparation } from "./app-preparation.ts";
import { TestAppLayout } from "./test-app-layout.ts";

// Builds Noldova Browser, the app in `app/`, for the tests of what only an app that is a browser itself does, in a folder of its own. The
// ad blocker starts off in it, as in the fixture host app, since it would download its filter lists.
export class BrowserAppBuild {
  private static readonly SOURCE_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "app");
  private static readonly TEMPLATE_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "_build", "e2e-browser-template");
  private static readonly APP_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "_build", "e2e-browser");
  // Its window has no Settings button in the title bar; each of its tabs has an address field.
  private static readonly STARTED_CONTROL: string = "input.nol-browser-toolbar-field";
  private static readonly SETTING_DEFAULTS: string = "settingDefaults";

  public static async prepareAsync(): Promise<AppLayout> {
    await cp(BrowserAppBuild.SOURCE_FOLDER, BrowserAppBuild.TEMPLATE_FOLDER, { recursive: true, force: true, filter: t => !["node_modules", "_build"].includes(path.basename(t)) });
    const file = path.join(BrowserAppBuild.TEMPLATE_FOLDER, "package.json");
    const manifest = JsonReader.parse(await readFile(file, "utf8"));
    const desktop = manifest.readObject("desktop");
    const settingDefaults = { ...desktop.readObject(BrowserAppBuild.SETTING_DEFAULTS).toJson(), "browser.blockAds": false };
    await writeFile(file, `${JSON.stringify({ ...manifest.toJson(), desktop: { ...desktop.toJson(), settingDefaults } }, null, 2)}\n`);
    await AppPreparation.runAsync(BrowserAppBuild.TEMPLATE_FOLDER, BrowserAppBuild.APP_FOLDER,
      [["run", "install:app"], ["run", "build:app"], ["exec", "--", "noldova-desktop-build", "desktop-tools", "help"]]);
    return new AppLayout(BrowserAppBuild.APP_FOLDER, BrowserAppBuild.STARTED_CONTROL);
  }
}
