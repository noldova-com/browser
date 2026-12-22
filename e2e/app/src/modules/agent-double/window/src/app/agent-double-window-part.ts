/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { DocumentContribution, type IWindowPart, type IWindowPartContext } from "@noldova/desktop.window";

export class AgentDoubleWindowPart implements IWindowPart {
  private static readonly PAGE_OPENING_EVENT: string = "agent-double.pageOpening";
  private static readonly OPEN_PAGE_COMMAND: string = "browser.openPage";
  private static readonly PAGE_CLOSING_EVENT: string = "agent-double.pageClosing";
  private static readonly CLOSE_PAGE_COMMAND: string = "browser.closePage";
  private static readonly LISTEN_METHOD: string = "agent-double.listen";
  private static readonly TAB_SHARING_EVENT: string = "agent-double.tabSharing";
  private static readonly SHARE_TAB_COMMAND: string = "browser.shareTab";
  private static readonly SHARE_ATTEMPTS: number = 50;
  private static readonly SHARE_PAUSE_MILLISECONDS: number = 100;
  private static readonly CARD_SHOWING_EVENT: string = "agent-double.cardShowing";
  private static readonly CARD_DOCUMENT: string = "agent-double.card";

  public readonly moduleId: string = "agent-double";
  private stopListening: (() => void)[] = [];

  public async activateAsync(context: IWindowPartContext): Promise<void> {
    context.registerDocument(new DocumentContribution(AgentDoubleWindowPart.CARD_DOCUMENT,
      () => import("./agent-double-card.component").then(t => t.AgentDoubleCardComponent)));
    this.stopListening = [
      context.onEvent(AgentDoubleWindowPart.PAGE_OPENING_EVENT, t => void AgentDoubleWindowPart.openAsync(context, t)),
      context.onEvent(AgentDoubleWindowPart.PAGE_CLOSING_EVENT, t => void AgentDoubleWindowPart.closeAsync(context, t)),
      context.onEvent(AgentDoubleWindowPart.TAB_SHARING_EVENT, t => void AgentDoubleWindowPart.shareAsync(context, t)),
      context.onEvent(AgentDoubleWindowPart.CARD_SHOWING_EVENT, t => void AgentDoubleWindowPart.showCardAsync(context, t))
    ];
    await context.requestAsync(AgentDoubleWindowPart.LISTEN_METHOD, null);
  }

  public async reconnectAsync(): Promise<boolean> {
    return false;
  }

  public async deactivateAsync(): Promise<void> {
    for (const stop of this.stopListening)
      stop();
    this.stopListening = [];
  }

  // The page shares once its tab shows it, which can come after the open resolves.
  private static async shareAsync(context: IWindowPartContext, sharing: JsonValue): Promise<void> {
    const fields: JsonReader = JsonReader.fromValue(sharing);
    const opening: JsonObject = { url: fields.readString("url") };
    try {
      const instance: JsonValue = await context.runCommandAsync(AgentDoubleWindowPart.OPEN_PAGE_COMMAND, opening);
      const share: JsonObject = fields.hasField("targetId") ? {
        instance,
        targetId: fields.readString("targetId"),
        targetLabel: fields.readString("targetLabel")
      } : {
        instance,
        session: fields.readString("session"),
        agentName: fields.readString("agentName")
      };
      for (let attempt = 1; ; attempt++)
        try {
          await context.runCommandAsync(AgentDoubleWindowPart.SHARE_TAB_COMMAND, share);
          return;
        }
        catch (error: unknown) {
          if (attempt >= AgentDoubleWindowPart.SHARE_ATTEMPTS)
            throw error;
          await new Promise(resolve => setTimeout(resolve, AgentDoubleWindowPart.SHARE_PAUSE_MILLISECONDS));
        }
    }
    catch (error: unknown) {
      console.error(`The agent double couldn't share the tab ${JSON.stringify(sharing)}: ${String(error)}`);
    }
  }

  private static async showCardAsync(context: IWindowPartContext, asked: JsonValue): Promise<void> {
    const { AgentDoubleCardComponent } = await import("./agent-double-card.component");
    AgentDoubleCardComponent.show(asked);
    context.openDocument(AgentDoubleWindowPart.CARD_DOCUMENT, "1", "Card");
  }

  private static async openAsync(context: IWindowPartContext, opening: JsonValue): Promise<void> {
    try {
      await context.runCommandAsync(AgentDoubleWindowPart.OPEN_PAGE_COMMAND, opening);
    }
    catch (error: unknown) {
      console.error(`The agent double couldn't open the page ${JSON.stringify(opening)}: ${String(error)}`);
    }
  }

  private static async closeAsync(context: IWindowPartContext, closing: JsonValue): Promise<void> {
    try {
      await context.runCommandAsync(AgentDoubleWindowPart.CLOSE_PAGE_COMMAND, closing);
    }
    catch (error: unknown) {
      console.error(`The agent double couldn't close the page ${JSON.stringify(closing)}: ${String(error)}`);
    }
  }
}
