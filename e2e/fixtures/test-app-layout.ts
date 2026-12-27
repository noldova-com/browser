/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { AppLayout } from "./app-layout.ts";

export class TestAppLayout {
  public static readonly REPOSITORY_ROOT: string = path.resolve(import.meta.dirname, "..", "..");
  public static readonly TEMPLATE_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "e2e", "app");
  public static readonly ARCHIVES_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "_packages");
  public static readonly APP_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "_build", "e2e-app");
  public static readonly REPORT_FOLDER: string = path.join(TestAppLayout.REPOSITORY_ROOT, "_build", "e2e");
  // The folder of a run's own report and results, when it isn't REPORT_FOLDER.
  public static readonly REPORT_VARIABLE: string = "NOLDOVA_E2E_REPORT";
  public static readonly FIXTURE_APP: AppLayout = new AppLayout(TestAppLayout.APP_FOLDER, ".nol-window-row-settings");
}
