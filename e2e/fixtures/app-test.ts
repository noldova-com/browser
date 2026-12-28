/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { test as base, expect } from "playwright/test";

import type { AppLayout } from "./app-layout.ts";
import { FixtureServers } from "./fixture-servers.ts";
import { LaunchSettings } from "./launch-settings.ts";
import { LoopbackGuard } from "./loopback-guard.ts";
import { MachineState } from "./machine-state.ts";
import { QuitChecks } from "./quit-checks.ts";
import { RecordingProxy } from "./recording-proxy.ts";
import { SecretStorage } from "./secret-storage.ts";
import { TestAppLayout } from "./test-app-layout.ts";
import { TestApp } from "./test-app.ts";

export { expect } from "playwright/test";

// The fixtures every spec gets, and the options a spec may set with test.use.
interface IAppFixtures {
  readonly layout: AppLayout;
  readonly dataFiles: Readonly<Record<string, string>>;
  readonly waitsForStart: boolean;
  readonly deviceScale: number | null;
  readonly opensSites: boolean;
  readonly secretStorage: SecretStorage;
  readonly expectedViolations: readonly string[];
  readonly servers: FixtureServers;
  readonly loopbackProxy: RecordingProxy;
  readonly quitChecks: QuitChecks;
  readonly app: TestApp;
  readonly guard: LoopbackGuard;
}

export const test = base.extend<IAppFixtures>({
  layout: async ({}, use) => use(TestAppLayout.FIXTURE_APP),
  dataFiles: [{}, { option: true }],
  waitsForStart: [true, { option: true }],
  deviceScale: [null, { option: true }],
  opensSites: [true, { option: true }],
  secretStorage: [SecretStorage.SYSTEM, { option: true }],
  expectedViolations: [[], { option: true }],
  servers: async ({}, use, testInfo) => {
    const servers = new FixtureServers();
    try {
      await use(servers);
    }
    finally {
      try {
        if (testInfo.status !== testInfo.expectedStatus)
          await testInfo.attach("requests.log", { body: servers.log.join("\n"), contentType: "text/plain" });
      }
      finally {
        await servers.closeAsync();
      }
    }
  },
  loopbackProxy: async ({}, use, testInfo) => {
    const proxy = await RecordingProxy.startAsync();
    try {
      await use(proxy);
      expect(proxy.take(), "The recording proxy received a request after the guard read it, while the app quit.").toEqual([]);
    }
    finally {
      try {
        if (testInfo.status !== testInfo.expectedStatus)
          await testInfo.attach("proxy.log", { body: proxy.log.join("\n"), contentType: "text/plain" });
      }
      finally {
        await proxy.closeAsync();
      }
    }
  },
  quitChecks: async ({}, use) => {
    const checks = new QuitChecks();
    await use(checks);
    await checks.runAsync();
  },
  // It takes quitChecks, which it doesn't use, so those run only once this fixture has quit the app.
  app: async ({ layout, dataFiles, waitsForStart, deviceScale, opensSites, secretStorage, loopbackProxy, quitChecks: _ }, use, testInfo) => {
    const app = await TestApp.launchAsync(layout, testInfo, dataFiles, LaunchSettings.forRun(loopbackProxy.address, deviceScale, opensSites), secretStorage).catch(async (error: unknown) => {
      await MachineState.attachAsync(testInfo);
      throw error;
    });
    // The test's status is still "passed" when the start throws, as Playwright records the error after this teardown.
    let isStarted = false;
    try {
      if (waitsForStart)
        await app.waitForStartAsync();
      isStarted = true;
      await use(app);
    }
    finally {
      try {
        if (!isStarted || testInfo.status !== testInfo.expectedStatus) {
          await MachineState.attachAsync(testInfo);
          await app.attachViewLogAsync();
        }
      }
      finally {
        await app.quitAsync();
      }
    }
  },
  guard: [async ({ servers, loopbackProxy, app, expectedViolations }, use) => {
    const guard = new LoopbackGuard(servers, loopbackProxy, { peekEndsAsync: () => app.viewRequests.peekEndsAsync(), takeAsync: () => app.viewRequests.takeAsync() });
    await use(guard);
    await expect.poll(() => guard.listUnendedAsync(), { message: "The recording proxy received a request whose end no view reported by the test's end." }).toEqual([]);
    await expect.poll(() => app.viewRequests.inFlightAsync(), { message: "A view's request was still in flight at the test's end." }).toEqual([]);
    expect(await guard.takeViolationsAsync(), "The guard's violations differ from the ones the test expects.").toEqual(expectedViolations);
  }, { auto: true }]
});
