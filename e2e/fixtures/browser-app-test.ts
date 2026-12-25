/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AppLayout } from "./app-layout.ts";
import { test } from "./app-test.ts";
import { BrowserAppBuild } from "./browser-app-build.ts";
import { HangLimits } from "./hang-limits.ts";

interface IBrowserAppFixtures {
  readonly browserApp: AppLayout;
}

// The fixtures of app-test.ts over Noldova Browser instead of the fixture host app. The worker that runs the first such test builds it.
export const browserAppTest = test.extend<object, IBrowserAppFixtures>({
  browserApp: [async ({}, use) => use(await BrowserAppBuild.prepareAsync()), { scope: "worker", timeout: HangLimits.BROWSER_APP_IS_BUILT_WITHIN_MS }],
  layout: async ({ browserApp }, use) => use(browserApp)
});
