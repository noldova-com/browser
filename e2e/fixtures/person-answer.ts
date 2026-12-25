/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, expect } from "playwright/test";

// The person's answer to a page's question, whose buttons take no press until the question has been in view for half a second.
export class PersonAnswer {
  // Presses again until the question goes, as a person does whose first press came too early.
  public static async pressAsync(question: Locator, button: string): Promise<void> {
    await expect(question, "The page's question never came.").toBeVisible();
    await expect(async () => {
      if (await question.count() > 0)
        await question.getByRole("button", { name: button, exact: true }).click({ timeout: 1_000 });
      await expect(question).toHaveCount(0, { timeout: 250 });
    }, { message: `The question took no press on ${button}.` }).toPass();
  }
}
