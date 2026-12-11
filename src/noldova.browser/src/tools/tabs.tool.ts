/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, type ToolCall, ToolContent, ToolResult } from "@noldova/desktop.runtime";

import { PageNotOpenException } from "../exceptions/page-not-open.exception.ts";
import { PageUnboundException } from "../exceptions/page-unbound.exception.ts";
import { TabNotSharedException } from "../exceptions/tab-not-shared.exception.ts";
import type { IBrowserTool } from "../interfaces/i-browser-tool.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import { CallOptions } from "../models/call-options.ts";
import type { OriginPage } from "../models/origin-page.ts";
import type { SessionPage } from "../models/session-page.ts";
import type { TabShare } from "../models/tab-share.ts";
import { ToolDescriptors } from "../models/tool-descriptors.ts";
import type { ToolKit } from "../models/tool-kit.ts";
import { Resources } from "../resources.ts";
import { HistoryPageReader } from "../services/history-page.reader.ts";
import { InputValidator } from "../services/input.validator.ts";
import { ToolResults } from "../services/tool-results.ts";

// Lists the pages a session can use: its own page, while the app bound one that is open, and each tab the person shared with it, by the
// address and title its history shows, which are the page's own words and so untrusted.
export class TabsTool implements IBrowserTool {
  private readonly kit: ToolKit;
  public readonly descriptor: IToolDescriptor = ToolDescriptors.tabs;

  public constructor(kit: ToolKit) {
    this.kit = kit;
  }

  public async callAsync(call: ToolCall, progress: ActionProgress): Promise<ToolResult> {
    InputValidator.readObject(call.arguments);
    const options: CallOptions = new CallOptions(call.signal, call.deadline, BrowserLimits.maximumNodeReplyBytes, false, progress);
    const content: ToolContent[] = [];
    const own: SessionPage | null = this.findOwn(call);
    if (!Object.isNull(own)) {
      const shown: OriginPage = await HistoryPageReader.readAsync(this.kit.calls, own.viewId, options);
      content.push(...ToolResults.untrusted(shown.origin,
        [ToolContent.fromText(Resources.formatOwnPage(own.instance, shown.page.url, shown.page.title), shown.origin)]));
    }
    for (const share of this.kit.shares.forSession(call.session)) {
      const page: SessionPage | null = this.findShared(share);
      if (Object.isNull(page))
        continue;
      const shown: OriginPage = await HistoryPageReader.readAsync(this.kit.calls, page.viewId, options);
      const isAllowed: boolean = shown.origin === Resources.opaquePageOrigin || share.allows(shown.origin);
      const line: string = isAllowed ? Resources.formatSharedPage(share.instance, shown.page.url, shown.page.title)
        : Resources.formatUnallowedSharedPage(share.instance, shown.origin);
      content.push(...ToolResults.untrusted(shown.origin, [ToolContent.fromText(line, shown.origin)]));
    }
    return new ToolResult(content.length === 0 ? [ToolContent.fromText(Resources.noPages, null)] : content);
  }

  private findOwn(call: ToolCall): SessionPage | null {
    try {
      return this.kit.pages.findOwn(call);
    }
    catch (error) {
      if (error instanceof PageUnboundException || error instanceof PageNotOpenException)
        return null;
      throw error;
    }
  }

  private findShared(share: TabShare): SessionPage | null {
    try {
      return this.kit.pages.findShared(share);
    }
    catch (error) {
      if (error instanceof TabNotSharedException || error instanceof PageNotOpenException || error instanceof PageUnboundException)
        return null;
      throw error;
    }
  }
}
