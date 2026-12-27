/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The names of the end-to-end run's Playwright projects, and the tags that put a test in one: a test over Noldova Browser has the one, a test
// that needs the operating system's foreground focus, or the mouse to stay where it is, the other, and a test that is both has both.
export class TestProjects {
  public static readonly OTHERS: string = "others";
  public static readonly BROWSER_APP: string = "browser app";
  public static readonly FOREGROUND_FOCUS: string = "foreground focus";
  public static readonly BROWSER_APP_IN_FRONT: string = "browser app in front";
  public static readonly BROWSER_APP_TAG: string = "@browser-app";
  public static readonly FOREGROUND_FOCUS_TAG: string = "@foreground-focus";
  public static readonly OVER_BROWSER_APP: readonly string[] = [TestProjects.BROWSER_APP, TestProjects.BROWSER_APP_IN_FRONT];
  public static readonly ALONE: readonly string[] = [TestProjects.FOREGROUND_FOCUS, TestProjects.BROWSER_APP_IN_FRONT];
  public static readonly TOGETHER: readonly string[] = [TestProjects.BROWSER_APP, TestProjects.OTHERS];
}
