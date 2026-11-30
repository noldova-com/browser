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
  // Set by a test through the window's page: while true, each web view the module's window part opens fails, as when the base gives it none.
  var browserTestFailsViewOpens: boolean | undefined;
}

// A fixture-only double: the module's window part, whose context's web views fail to open while a test asks for it, so a test sees the pane
// of a page the base gave no view. Every other part, and every other member of the context, is the base's own.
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

  public static context(context: IWindowPartContext): IWindowPartContext {
    const webViews: IWindowWebViews = {
      openAsync: (pane, profileKey, options) => globalThis.browserTestFailsViewOpens === true
        ? Promise.reject(new Error(ViewOpenFailures.MESSAGE))
        : context.webViews.openAsync(pane, profileKey, options)
    };
    return new Proxy(context, { get: (target, key, receiver) => key === "webViews" ? webViews : Reflect.get(target, key, receiver) });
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
    return this.part.activateAsync(ViewOpenFailures.context(context));
  }

  public reconnectAsync(): Promise<boolean> {
    return this.part.reconnectAsync();
  }

  public deactivateAsync(): Promise<void> {
    return this.part.deactivateAsync();
  }
}
