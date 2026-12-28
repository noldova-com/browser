/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CheckSite } from "./check-site.ts";
import { InstalledApp } from "./installed-app.ts";
import { PackageCheck } from "./package-check.ts";
import { SystemInput } from "./system-input.ts";

// The release's check of its finished package, which Noldova Desktop's check-package.yml runs in a job of its own. It runs before any install, so
// these files import nothing but Node.js.
const { CI, PACKAGE_ARCHITECTURE, PACKAGE_EVIDENCE, PACKAGE_FOLDER, PACKAGE_VERSION } = process.env;
if (CI !== "true")
  throw new Error("The package check installs the app and takes over the mouse and the keyboard, so it runs only on a CI machine that is thrown away.");
if (PACKAGE_ARCHITECTURE === undefined || PACKAGE_EVIDENCE === undefined || PACKAGE_FOLDER === undefined || PACKAGE_VERSION === undefined)
  throw new Error("The package check needs PACKAGE_ARCHITECTURE, PACKAGE_EVIDENCE, PACKAGE_FOLDER and PACKAGE_VERSION.");
const fileName = `rose-${Date.now()}.txt`;
const site = await CheckSite.startAsync(fileName);
const app = await InstalledApp.installAsync(PACKAGE_FOLDER, PACKAGE_VERSION, PACKAGE_ARCHITECTURE);
console.log(`Installed ${PACKAGE_VERSION}.`);
const failed = [...await new PackageCheck(app, site, new SystemInput(), fileName, PACKAGE_EVIDENCE).runAsync()];
try {
  await app.stopAsync();
}
catch (error) {
  failed.push("the app ends");
  console.log(`::error::Failed: the app ends. ${error instanceof Error ? error.message : String(error)}`);
}
await InstalledApp.keepLogsAsync(PACKAGE_EVIDENCE).catch((error: unknown) => console.log(`The app's log couldn't be kept: ${String(error)}`));
await site.closeAsync();
if (failed.length > 0)
  console.log(`Failed: ${failed.join("; ")}.`);
process.exit(failed.length === 0 ? 0 : 1);
