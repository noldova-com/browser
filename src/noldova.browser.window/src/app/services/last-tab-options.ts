/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SettingOption } from "@noldova/desktop.protocol";

import { Resources } from "../../resources.ts";
import { LastTabChoice } from "../enums/last-tab-choice.ts";

// The choices of When the last tab closes. Only an app that is a browser offers to close the window, since another app's window holds more than tabs.
export class LastTabOptions {
  private static readonly EVERYWHERE: readonly SettingOption[] = [
    new SettingOption(LastTabChoice.NoTab, Resources.showNoTab), new SettingOption(LastTabChoice.NewTab, Resources.openNewTab)
  ];

  public static of(isBrowserApp: boolean): readonly SettingOption[] {
    return isBrowserApp ? [new SettingOption(LastTabChoice.CloseWindow, Resources.closeWindow), ...LastTabOptions.EVERYWHERE] : LastTabOptions.EVERYWHERE;
  }
}
