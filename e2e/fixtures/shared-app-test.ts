/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { test } from "./app-test.ts";
import { MachineState } from "./machine-state.ts";
import { SharedApp } from "./shared-app.ts";

interface ISharedAppFixtures {
  readonly sharedApp: SharedApp;
}

// The fixtures of app-test.ts, whose guard checks each test, over one app for every test of the worker, started without the options that
// test.use sets. It's only for tests that leave the app as they found it and check that they do.
export const sharedAppTest = test.extend<object, ISharedAppFixtures>({
  sharedApp: [async ({}, use) => {
    const shared = await SharedApp.createAsync();
    try {
      await use(shared);
    }
    finally {
      await shared.closeAsync();
    }
  }, { scope: "worker" }],
  servers: async ({ sharedApp }, use, testInfo) => {
    try {
      await use(sharedApp.servers);
    }
    finally {
      if (testInfo.status !== testInfo.expectedStatus)
        await testInfo.attach(SharedApp.REQUESTS_LOG, { body: sharedApp.servers.log.join("\n"), contentType: "text/plain" });
    }
  },
  loopbackProxy: async ({ sharedApp }, use, testInfo) => {
    try {
      await use(sharedApp.proxy);
    }
    finally {
      if (testInfo.status !== testInfo.expectedStatus)
        await testInfo.attach(SharedApp.PROXY_LOG, { body: sharedApp.proxy.log.join("\n"), contentType: "text/plain" });
    }
  },
  app: async ({ sharedApp }, use, testInfo) => {
    const app = await sharedApp.startAsync(testInfo).catch(async (error: unknown) => {
      await MachineState.attachAsync(testInfo);
      throw error;
    });
    try {
      await use(app);
    }
    finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        await MachineState.attachAsync(testInfo);
        await app.attachViewLogAsync();
        await app.attachLogsAsync();
      }
    }
  }
});
