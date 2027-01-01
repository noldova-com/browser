/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TestInfo } from "playwright/test";

import { SystemInput } from "../packaged/system-input.ts";
import { MachineState } from "./machine-state.ts";

// What the system's mouse met when a drag failed: a picture, and the name of the program in front. Only a hosted machine's whole screen is kept:
// elsewhere it can show a person's own windows, so the picture is of the app's window alone.
export class MouseEvidence {
  public static async attachAsync(info: Pick<TestInfo, "attach" | "outputPath">, input: Pick<SystemInput, "readFrontAsync" | "takePictureAsync">,
    takeAppPictureAsync: (file: string) => Promise<unknown>): Promise<void> {
    const picture = info.outputPath("seen");
    const file = `${picture}.png`;
    // Each says why it is missing, so neither takes the other with it.
    try {
      await (SystemInput.isHosted ? input.takePictureAsync(picture) : takeAppPictureAsync(file));
      await info.attach("seen.png", { path: file, contentType: "image/png" });
    }
    catch (error: unknown) {
      await info.attach("seen.txt", { body: MachineState.unreadOf(error), contentType: "text/plain" });
    }
    await info.attach("in-front.txt", { body: await input.readFrontAsync().catch((error: unknown) => MachineState.unreadOf(error)), contentType: "text/plain" });
  }
}
