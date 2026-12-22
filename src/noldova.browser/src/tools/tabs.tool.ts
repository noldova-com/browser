/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, type ToolCall, ToolContent, ToolResult } from "@noldova/desktop.runtime";

import { MalformedReplyException } from "../exceptions/malformed-reply.exception.ts";
import { PageNotOpenException } from "../exceptions/page-not-open.exception.ts";
import { PageUnboundException } from "../exceptions/page-unbound.exception.ts";
import { TabNotSharedException } from "../exceptions/tab-not-shared.exception.ts";
import type { IBrowserTool } from "../interfaces/i-browser-tool.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import { CallOptions } from "../models/call-options.ts";
import type { FrameFacts } from "../models/frame-facts.ts";
import type { OriginPage } from "../models/origin-page.ts";
import type { SessionPage } from "../models/session-page.ts";
import type { TabShare } from "../models/tab-share.ts";
import { ToolDescriptors } from "../models/tool-descriptors.ts";
import type { ToolKit } from "../models/tool-kit.ts";
import { Resources } from "../resources.ts";
import { HistoryPageReader } from "../services/history-page.reader.ts";
import { InputValidator } from "../services/input.validator.ts";
import { ToolFailures } from "../services/tool-failures.ts";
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
      const shown: OriginPage | null = await this.readOpenAsync(own.viewId, options);
      if (!Object.isNull(shown))
        content.push(...ToolResults.untrusted(shown.origin,
          [ToolContent.fromText(Resources.formatOwnPage(own.instance, shown.page.url, shown.page.title), shown.origin)]));
    }
    // A different tab can be revoked while another entry waits for the engine. Check every
    // captured binding again in the same turn that hands the list back.
    const entries: (() => void)[] = [];
    for (const share of this.kit.shares.list()) {
      const access = this.kit.shares.access(call, share);
      if (Object.isNull(access))
        continue;
      const page: SessionPage | null = this.findShared(share);
      if (Object.isNull(page))
        continue;
      const entry = await this.sharedEntryAsync(share, page.viewId, options);
      if (!Object.isNull(entry))
        entries.push(() => {
          if (this.kit.shares.access(call, share) === access && this.findShared(share)?.viewId === page.viewId)
            content.push(...entry);
        });
    }
    for (const append of entries)
      append();
    return new ToolResult(content.length === 0 ? [ToolContent.fromText(Resources.noPages, null)] : content);
  }

  // The page the view shows, or null for one that closed while the list read it.
  private async readOpenAsync(viewId: string, options: CallOptions): Promise<OriginPage | null> {
    try {
      return await HistoryPageReader.readAsync(this.kit.calls, viewId, options);
    }
    catch (error) {
      if (ToolFailures.isViewClosed(error))
        return null;
      throw error;
    }
  }

  private async sharedEntryAsync(share: TabShare, viewId: string, options: CallOptions): Promise<readonly ToolContent[] | null> {
    try {
      const frame: FrameFacts = await this.kit.readFrameAsync(viewId, options);
      if (frame.origin === Resources.opaquePageOrigin || !Object.isNull(frame.failedUrl) || !frame.frameId || !frame.documentId)
        return null;
      let line: string;
      if (share.allows(frame.origin)) {
        const shown = await HistoryPageReader.readAsync(this.kit.calls, viewId, options);
        if (shown.origin !== frame.origin || shown.page.url !== frame.url
          || !frame.matchesDocument(await this.kit.readFrameAsync(viewId, options)))
          return null;
        line = Resources.formatSharedPage(share.instance, frame.url, shown.page.title);
      }
      else
        line = Resources.formatUnallowedSharedPage(share.instance, frame.origin);
      return ToolResults.untrusted(frame.origin, [ToolContent.fromText(line, frame.origin)]);
    }
    catch (error) {
      if (error instanceof MalformedReplyException || ToolFailures.isViewClosed(error))
        return null;
      throw error;
    }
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
