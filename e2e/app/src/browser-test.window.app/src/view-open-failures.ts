/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPart, IWindowPartContext, IWindowWebViews } from "@noldova/desktop.window";
import { WindowPartSource } from "@noldova/desktop.window/build";

declare global {
  // Set by a test through the window's page: how many of the next web views the module's window part opens fail, as when the base gives
  // a page none; each failure counts it down, so the test waits for 0 to know the open has failed.
  var browserTestViewOpenFailures: number | undefined;
}

// A fixture-only double: the module's window part, whose context's web views fail to open while a test asks for it, so a test sees the pane
// of a page the base gave no view. The part gets the base's own context, which the module keys its state by, with only its web views'
// openAsync wrapped; every other part is the base's own.
export class ViewOpenFailures {
  private static readonly MODULE_ID: string = "browser";
  private static readonly MESSAGE: string = "The fixture host app's double opened no view, as the test asked.";

  public static wrap(source: WindowPartSource): WindowPartSource {
    if (source.moduleId !== ViewOpenFailures.MODULE_ID)
      return source;
    return new WindowPartSource(source.moduleId, source.dependencies, source.viewNames, source.documentNames, source.commandNames, source.statusBarItemNames,
      source.topBarActionNames, source.notificationKinds, async () => new FailingViewsPart(await source.load()), source.placeholderNames,
      source.optionalDependencies, source.settingsPages, source.formerDocumentNames);
  }

  public static fail(webViews: IWindowWebViews): void {
    const open: IWindowWebViews["openAsync"] = webViews.openAsync.bind(webViews);
    webViews.openAsync = (pane, profileKey, options) => {
      const failures: number = globalThis.browserTestViewOpenFailures ?? 0;
      if (failures <= 0)
        return open(pane, profileKey, options);
      globalThis.browserTestViewOpenFailures = failures - 1;
      return Promise.reject(new Error(ViewOpenFailures.MESSAGE));
    };
  }
}

class FailingViewsPart implements IWindowPart {
  private readonly part: IWindowPart;

  public constructor(part: IWindowPart) {
    this.part = part;
  }

  public get moduleId(): string {
    return this.part.moduleId;
  }

  public activateAsync(context: IWindowPartContext): Promise<void> {
    ViewOpenFailures.fail(context.webViews);
    return this.part.activateAsync(context);
  }

  public reconnectAsync(): Promise<boolean> {
    return this.part.reconnectAsync();
  }

  public deactivateAsync(): Promise<void> {
    return this.part.deactivateAsync();
  }
}
