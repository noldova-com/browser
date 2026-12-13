/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageAction } from "@noldova/browser.protocol";
import { type IToolDescriptor, type ToolCall, type ToolResult } from "@noldova/desktop.runtime";

import { ArgumentNotOneOfException } from "../exceptions/argument-not-one-of.exception.ts";
import { UnknownKeyException } from "../exceptions/unknown-key.exception.ts";
import type { IBrowserTool } from "../interfaces/i-browser-tool.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import type { CallOptions } from "../models/call-options.ts";
import type { FrameFacts } from "../models/frame-facts.ts";
import type { KeyDefinition } from "../models/key-definition.ts";
import type { KeyPress } from "../models/key-press.ts";
import type { SessionPage } from "../models/session-page.ts";
import { ToolDescriptors } from "../models/tool-descriptors.ts";
import { ToolKit } from "../models/tool-kit.ts";
import { Resources } from "../resources.ts";
import { InputValidator } from "../services/input.validator.ts";
import { JsonShapes } from "../services/json-shapes.ts";
import { KeyApproval } from "../services/key-approval.ts";
import { KeyEvents } from "../services/key-events.ts";
import { ViewCalls } from "../services/view-calls.ts";
import type { JsonObject, JsonValue } from "../types/json-value.ts";

export class PressKeyTool implements IBrowserTool {
  private readonly kit: ToolKit;
  public readonly descriptor: IToolDescriptor = ToolDescriptors.pressKey;

  public constructor(kit: ToolKit) {
    this.kit = kit;
  }

  public async callAsync(call: ToolCall, progress: ActionProgress): Promise<ToolResult> {
    const input: JsonObject = InputValidator.readObject(call.arguments);
    const key: string = InputValidator.readText(input, Resources.keyField, Resources.maximumKeyLength);
    const definition: KeyDefinition | null = KeyEvents.find(key);
    if (Object.isNull(definition))
      throw new UnknownKeyException(key);
    const modifiers: readonly string[] = PressKeyTool.readModifiers(input[Resources.modifiersField] ?? []);
    const page: SessionPage = this.kit.pages.find(call);
    return this.kit.actAsync(call, page, PageAction.PressingKey, async activity => {
      const options: CallOptions = ToolKit.optionsFor(activity, call, progress, false);
      const frame: FrameFacts = await this.kit.readActingFrameAsync(page.viewId, options);
      const keys: KeyPress = KeyEvents.press(definition, KeyEvents.readBits(modifiers));
      const read = await KeyApproval.readFocusedAsync(this.kit, page.viewId, options);
      const approval = new KeyApproval(this.kit, page, frame, options, activity, call, progress, key, keys, modifiers, read);
      const risk = await approval.askAsync();
      await approval.confirmAsync(risk, true);
      return this.kit.doneAsync(call, page, frame.frameId, Resources.pressed, null, options, async () => {
        if (page.isShared)
          await approval.confirmAsync(risk, false);
        await this.kit.calls.pressAsync(page.viewId, Resources.dispatchKeyEventMethod, keys.down, keys.up, ViewCalls.holding(options));
        // A key other than Enter or Space submits no form and follows no link by itself, so a document changed by now ends the call as
        // uncertain, even when the page's own handler of the key navigated.
        if (!Resources.activatingKeys.includes(key))
          await this.kit.confirmDocumentAsync(page.viewId, frame.documentId, options);
      });
    });
  }

  private static readModifiers(value: JsonValue): readonly string[] {
    if (!JsonShapes.isArray(value))
      throw new ArgumentNotOneOfException(Resources.modifiersField, Resources.keyModifiers);
    const modifiers: string[] = [];
    for (const modifier of value) {
      if (!Object.isString(modifier) || !Resources.keyModifiers.includes(modifier) || modifiers.includes(modifier))
        throw new ArgumentNotOneOfException(Resources.modifiersField, Resources.keyModifiers);
      modifiers.push(modifier);
    }
    return modifiers;
  }
}
