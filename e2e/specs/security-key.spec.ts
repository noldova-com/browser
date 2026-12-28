/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { KeySite } from "../fixtures/key-site.ts";
import { KeyTrace } from "../fixtures/key-trace.ts";
import { PersonAnswer } from "../fixtures/person-answer.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

interface IChoiceFixtures {
  readonly choiceSite: KeySite;
}

const choice = test.extend<IChoiceFixtures>({
  choiceSite: async ({ app, servers }, use, info) => {
    const site = await KeySite.openAsync(app, servers, true);
    const trace = await KeyTrace.startAsync(app);
    try {
      await use(site);
    }
    finally {
      if (info.status !== info.expectedStatus)
        await trace.attachAsync(app, info);
    }
  }
});

test.describe("a page that waits for the person's security key", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, () => {
  test.skip(process.platform === "win32", "Windows shows its own window for security keys.");

  test("is named above the page until the person cancels, which the page hears at once", async ({ app, servers }) => {
    const site = await KeySite.openAsync(app, servers, false);

    await site.askAsync();
    await expect(site.notice).toHaveAccessibleName(/^shop\.localhost(:\d+)? asks for your security key\. Plug it in and touch it\.$/u);
    await site.expectGotAsync("waits");
    await PersonAnswer.pressAsync(app, site.notice, "Cancel");
    await site.expectGotAsync("NotAllowedError");
  });

  choice("signs in with the account the person chooses of the key's several", async ({ app, choiceSite: site }) => {
    await site.saveAccountAsync("Ada");
    await site.saveAccountAsync("Grace");
    await expect(site.notice, "The notice stayed once the key had answered.").toHaveCount(0);

    await site.askAsync();
    await expect(site.notice).toHaveAccessibleName(/^shop\.localhost(:\d+)? asks which account on your security key to use\.$/u);
    await PersonAnswer.pressAsync(app, site.notice, "Grace");
    await site.expectGotAsync("Grace");
  });
});
