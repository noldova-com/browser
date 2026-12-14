/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageAction, type PageBox } from "@noldova/browser.protocol";
import { type IPermissionDetail, type IPermissionRequest, type IToolDescriptor, PermissionDetailKind, type ToolCall, type ToolResult, ToolRisk }
  from "@noldova/desktop.runtime";

import { FieldNotVisibleException } from "../exceptions/field-not-visible.exception.ts";
import { NotSubmittedException } from "../exceptions/not-submitted.exception.ts";
import { SecretInSharedTabException } from "../exceptions/secret-in-shared-tab.exception.ts";
import type { IBrowserTool } from "../interfaces/i-browser-tool.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import type { CallOptions } from "../models/call-options.ts";
import type { ElementFacts } from "../models/element-facts.ts";
import type { ElementReference } from "../models/element-reference.ts";
import type { FrameFacts } from "../models/frame-facts.ts";
import type { KeyPress } from "../models/key-press.ts";
import type { SessionPage } from "../models/session-page.ts";
import { ToolDescriptors } from "../models/tool-descriptors.ts";
import { ToolKit } from "../models/tool-kit.ts";
import { Resources } from "../resources.ts";
import { InputValidator } from "../services/input.validator.ts";
import { KeyEvents } from "../services/key-events.ts";
import { PermissionCards } from "../services/permission-cards.ts";
import { RiskClassifier } from "../services/risk-classifier.ts";
import { ViewCalls } from "../services/view-calls.ts";
import type { JsonObject } from "../types/json-value.ts";

export class TypeTool implements IBrowserTool {
  private readonly kit: ToolKit;
  public readonly descriptor: IToolDescriptor = ToolDescriptors.type;

  public constructor(kit: ToolKit) {
    this.kit = kit;
  }

  public async callAsync(call: ToolCall, progress: ActionProgress): Promise<ToolResult> {
    const input: JsonObject = InputValidator.readObject(call.arguments);
    const reference: string = InputValidator.readText(input, Resources.referenceField, BrowserLimits.maximumReferenceLength);
    const text: string = InputValidator.readText(input, Resources.textField, BrowserLimits.maximumTypedTextLength);
    const isSubmitting: boolean = InputValidator.readFlag(input, Resources.submitField);
    const page: SessionPage = this.kit.pages.find(call);
    return this.kit.actAsync(call, page, PageAction.Typing, async activity => {
      const options: CallOptions = ToolKit.optionsFor(activity, call, progress, true);
      const frame: FrameFacts = await this.kit.readActingFrameAsync(page.viewId, options);
      const element: ElementReference = await this.kit.findReferencedNodeAsync(call.session, reference, page.viewId, frame.documentId, options);
      const { facts, shown, risk } = await this.kit.approveElementAsync(call, page, frame, element, options, async (facts, shown) => {
        if (page.isShared && RiskClassifier.isSecretField(facts.path))
          throw new SecretInSharedTabException();
        const risk: ToolRisk = RiskClassifier.classifyTyping(facts.path, isSubmitting, facts.form);
        const details: IPermissionDetail[] = [PermissionCards.page(frame.url, facts.page.title), ...PermissionCards.element(facts, shown),
          PermissionCards.typed(text, risk === ToolRisk.High)];
        if (isSubmitting)
          details.push({ label: Resources.submitLabel, kind: PermissionDetailKind.Text, value: Resources.submitValue });
        if (isSubmitting && RiskClassifier.submitsEnter(facts.path))
          details.push(...PermissionCards.sends(facts));
        // A field with no quads can still take the focus and the text; one the engine doesn't lay out, such as one under display: none, can't.
        const box: PageBox | null = await this.kit.readBoxAsync(page.viewId, element.backendNodeId, options, () => new FieldNotVisibleException());
        if (!Object.isNull(box))
          activity.aim(box, null);
        const request: IPermissionRequest = ToolKit.request(Resources.typeAction, PermissionCards.typeTitle(facts, shown, isSubmitting, frame.origin), frame.origin, details, risk,
          ToolKit.actingOptions(risk, !isSubmitting));
        await this.kit.followAsync(activity, element, request, options, () => this.kit.askAsync(activity, call, request, progress, async () => {
            const handing: CallOptions = ToolKit.handingOver(options);
            await this.kit.confirmDocumentAsync(page.viewId, frame.documentId, handing);
            await this.kit.calls.sendAsync(page.viewId, Resources.focusMethod, { backendNodeId: element.backendNodeId }, handing);
          }));
        return risk;
      });

      const classify = (now: ElementFacts): ToolRisk => RiskClassifier.classifyTyping(now.path, isSubmitting, now.form);
      await this.kit.calls.sendAsync(page.viewId, Resources.focusMethod, { backendNodeId: element.backendNodeId }, options);
      await this.kit.confirmRiskAsync(page.viewId, element.backendNodeId, facts, risk, classify, options);
      const isSelected: boolean = await this.kit.selectFieldAsync(page.viewId, element.backendNodeId, options);
      // The focus is checked after the selection, right before the text. The selection's select and selectionchange events fire at the next
      // animation frame, so their handlers usually run after this check, in the window that remains, and it catches them only when a frame came first.
      if (page.isShared)
        await this.kit.confirmSharedElementAsync(call, page, frame, element, facts, shown, options);
      await this.kit.confirmFocusAsync(page.viewId, element.backendNodeId, facts, risk, classify, options);
      const deleting: KeyPress = KeyEvents.press(Resources.deleteKey, 0);
      if (text !== "")
        await this.kit.calls.sendAsync(page.viewId, Resources.insertTextMethod, { text }, options);
      else if (isSelected)
        await this.kit.calls.pressAsync(page.viewId, Resources.dispatchKeyEventMethod, deleting.down, deleting.up, ViewCalls.holding(options));
      // Typing doesn't navigate by itself, so a document changed by now went before or under the text, which ends the call as uncertain.
      await this.kit.confirmDocumentAsync(page.viewId, frame.documentId, options);
      return this.kit.doneAsync(call, page, frame.frameId, Resources.typed, shown, options, async () => {
        if (!isSubmitting)
          return;
        await this.kit.confirmRiskAsync(page.viewId, element.backendNodeId, facts, risk, classify, options, () => new NotSubmittedException());
        if (page.isShared) {
          await this.kit.confirmSharedElementAsync(call, page, frame, element, facts, shown, options);
          await this.kit.confirmFocusAsync(page.viewId, element.backendNodeId, facts, risk, classify, options);
        }
        const keys: KeyPress = KeyEvents.press(Resources.enterKey, 0);
        await this.kit.calls.pressAsync(page.viewId, Resources.dispatchKeyEventMethod, keys.down, keys.up, ViewCalls.holding(options));
      });
    });
  }
}
