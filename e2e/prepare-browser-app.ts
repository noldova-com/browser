/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { AppPreparation } from "./fixtures/app-preparation.ts";
import { TestAppLayout } from "./fixtures/test-app-layout.ts";

// A packaging run builds the app in its own folder, whose manifest it reads there; a developer's run keeps the checkout as it is.
const template = path.join(TestAppLayout.REPOSITORY_ROOT, "app");
const folder = process.argv.includes("--in-place") ? template : path.join(TestAppLayout.REPOSITORY_ROOT, "_build", "app");

await AppPreparation.runAsync(template, folder, [["run", "install:app"], ["run", "build:app"]]);
