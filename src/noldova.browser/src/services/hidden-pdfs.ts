/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewAction, type WebViewEvent, WebViewEventKind } from "@noldova/desktop.protocol";
import type { IModuleLog, IRuntimeWebViews } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import { ToolFailures } from "./tool-failures.ts";

// The views whose page is a PDF that shows nothing: Noldova Desktop gives a view an agent uses no viewer for one, as a PDF can open the
// system's print dialog by itself.
export class HiddenPdfs {
  private readonly views: Set<string> = new Set<string>();
  private readonly webViews: IRuntimeWebViews;
  private readonly log: IModuleLog;

  public constructor(webViews: IRuntimeWebViews, log: IModuleLog) {
    this.webViews = webViews;
    this.log = log;
  }

  public follow(event: WebViewEvent): void {
    if (event.kind === WebViewEventKind.State && event.details[Resources.isPdfHiddenField] === true)
      this.views.add(event.view);
    else if (event.kind === WebViewEventKind.State || event.kind === WebViewEventKind.Closed || event.kind === WebViewEventKind.Crashed)
      this.views.delete(event.view);
  }

  // The person took the page back, so its PDF loads again, now with its viewer.
  public async showAsync(instance: string): Promise<void> {
    for (const { id } of this.webViews.list().filter(t => t.pane.instance === instance && this.views.has(t.id)))
      try {
        await this.webViews.actAsync(id, WebViewAction.Reload);
      }
      catch (error) {
        if (!ToolFailures.isViewClosed(error))
          this.log.write(Resources.formatPdfNotShown(instance, String(error)));
      }
  }
}
