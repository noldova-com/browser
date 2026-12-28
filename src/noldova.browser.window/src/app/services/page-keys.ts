/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeyChord, WebViewKey } from "@noldova/desktop.protocol";

import { Resources } from "../../resources.ts";
import { ZoomStep } from "../enums/zoom-step.ts";

export class PageKeys {
  public static readonly reload: WebViewKey = new WebViewKey(Resources.reloadKey, [KeyChord.parse(Resources.reloadChord), KeyChord.parse(Resources.reloadFunctionKey)],
    [KeyChord.parse(Resources.reloadChord)]);
  public static readonly newPage: WebViewKey = new WebViewKey(Resources.newPageKey, [KeyChord.parse(Resources.newPageChord)]);
  public static readonly focusAddress: WebViewKey = new WebViewKey(Resources.focusAddressKey, [KeyChord.parse(Resources.focusAddressChord)]);
  public static readonly find: WebViewKey = new WebViewKey(Resources.findKey, [KeyChord.parse(Resources.findChord)]);
  public static readonly reopen: WebViewKey = new WebViewKey(Resources.reopenKey, [KeyChord.parse(Resources.reopenChord)]);
  // Desktop's own key for it goes to 100%, whatever Settings says.
  public static readonly resetZoom: WebViewKey = new WebViewKey(Resources.resetZoomKey, [KeyChord.parse(Resources.resetZoomChord)]);
  public static readonly developerTools: WebViewKey = new WebViewKey(Resources.developerToolsKey,
    [KeyChord.parse(Resources.developerToolsFunctionKey), KeyChord.parse(Resources.developerToolsChord)], [KeyChord.parse(Resources.developerToolsMacChord)]);
  public static readonly all: readonly WebViewKey[] = [PageKeys.reload, PageKeys.newPage, PageKeys.reopen, PageKeys.focusAddress, PageKeys.find, PageKeys.resetZoom,
    PageKeys.developerTools];

  public static platformOf(platform: string): string {
    if (platform.startsWith(Resources.macPlatformPrefix))
      return Resources.macPlatform;
    return platform.startsWith(Resources.windowsPlatformPrefix) ? Resources.windowsPlatform : Resources.linuxPlatform;
  }

  public static zoomKeysOf(platform: string): Readonly<Record<ZoomStep, string>> {
    const keys = Resources.zoomKeys;
    return platform === Resources.macPlatform
      ? { [ZoomStep.In]: keys[ZoomStep.In].mac, [ZoomStep.Out]: keys[ZoomStep.Out].mac, [ZoomStep.Reset]: keys[ZoomStep.Reset].mac }
      : { [ZoomStep.In]: keys[ZoomStep.In].other, [ZoomStep.Out]: keys[ZoomStep.Out].other, [ZoomStep.Reset]: keys[ZoomStep.Reset].other };
  }

  public static findKeyOf(platform: string): string {
    return platform === Resources.macPlatform ? Resources.findKeys.mac : Resources.findKeys.other;
  }

  public static developerToolsKeyOf(platform: string): string {
    return platform === Resources.macPlatform ? Resources.developerToolsKeys.mac : Resources.developerToolsKeys.other;
  }

  public static nameOf(event: KeyboardEvent, platform: string): string | null {
    return PageKeys.all.find(t => t.matches(event, platform))?.name ?? null;
  }
}
