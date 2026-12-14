/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IPermissionDetail, PermissionDetailKind, type ToolCall, ToolRisk } from "@noldova/desktop.runtime";

import { PageChangedAfterGrantException } from "../exceptions/page-changed-after-grant.exception.ts";
import { ReplyTooLargeException } from "../exceptions/reply-too-large.exception.ts";
import { SecretInSharedTabException } from "../exceptions/secret-in-shared-tab.exception.ts";
import type { AccessibilityNode } from "../models/accessibility-node.ts";
import type { ActionProgress } from "../models/action-progress.ts";
import { BrowserLimits } from "../models/browser-limits.ts";
import type { CallOptions } from "../models/call-options.ts";
import type { ElementFacts } from "../models/element-facts.ts";
import { FocusRead } from "../models/focus-read.ts";
import type { FrameFacts } from "../models/frame-facts.ts";
import type { KeyPress } from "../models/key-press.ts";
import type { PageActivity } from "../models/page-activity.ts";
import type { SessionPage } from "../models/session-page.ts";
import { ShownElement } from "../models/shown-element.ts";
import { ToolKit } from "../models/tool-kit.ts";
import { Resources } from "../resources.ts";
import { AccessibilitySnapshot } from "./accessibility-snapshot.ts";
import { DomLookup } from "./dom-lookup.ts";
import { PermissionCards } from "./permission-cards.ts";
import { RiskClassifier } from "./risk-classifier.ts";

export class KeyApproval {
  private readonly kit: ToolKit;
  private readonly page: SessionPage;
  private readonly frame: FrameFacts;
  private readonly options: CallOptions;
  private readonly activity: PageActivity;
  private readonly call: ToolCall;
  private readonly progress: ActionProgress;
  private readonly key: string;
  private readonly keys: KeyPress;
  private readonly modifiers: readonly string[];
  private readonly read: FocusRead;
  private readonly focused: number | null;
  private facts: ElementFacts | null = null;
  private shown: ShownElement | null = null;

  public constructor(kit: ToolKit, page: SessionPage, frame: FrameFacts, options: CallOptions, activity: PageActivity, call: ToolCall,
    progress: ActionProgress, key: string, keys: KeyPress, modifiers: readonly string[], read: FocusRead) {
    this.kit = kit;
    this.page = page;
    this.frame = frame;
    this.options = options;
    this.activity = activity;
    this.call = call;
    this.progress = progress;
    this.key = key;
    this.keys = keys;
    this.modifiers = modifiers;
    this.read = read;
    this.focused = read.node?.backendNodeId ?? null;
  }

  public async askAsync(): Promise<ToolRisk> {
    const { page, focused, options, call, frame } = this;
    this.facts = Object.isNull(focused) ? null : await this.kit.readElementAsync(page.viewId, focused, options);
    this.shown = await this.describeAsync(this.read.node, this.facts);
    if (page.isShared) {
      if (Object.isNull(focused) || Object.isNull(this.facts) || Object.isNull(this.facts.path) || Object.isNull(this.shown))
        throw new PageChangedAfterGrantException();
      await this.kit.confirmSharedFrameAsync(call, page, frame, options);
    }
    return this.askForElementAsync();
  }

  public async confirmAsync(risk: ToolRisk, mayAsk: boolean): Promise<void> {
    const { page, frame, options, focused, key, call, facts, shown } = this;
    if (!page.isShared)
      await this.kit.confirmDocumentAsync(page.viewId, frame.documentId, options);
    const current = (await KeyApproval.readFocusedAsync(this.kit, page.viewId, options)).node;
    if ((current?.backendNodeId ?? null) !== focused)
      throw new PageChangedAfterGrantException();
    if (Object.isNull(focused) || Object.isNull(facts))
      return;
    if (!page.isShared) {
      await this.kit.confirmRiskAsync(page.viewId, focused, facts, risk, now => RiskClassifier.classifyKey(key, now.path, now.form), options);
      return;
    }
    const next = await this.kit.readElementAsync(page.viewId, focused, options);
    const label = await this.describeAsync(current, next);
    await this.kit.confirmSharedFrameAsync(call, page, frame, options);
    if (Object.isNull(label) || Object.isNull(next.path))
      throw new PageChangedAfterGrantException();
    if (facts.matches(next) && shown?.matches(label))
      return;
    if (!mayAsk)
      throw new PageChangedAfterGrantException();
    this.facts = next;
    this.shown = label;
    await this.askForElementAsync();
  }

  private async describeAsync(current: AccessibilityNode | null, facts: ElementFacts | null): Promise<ShownElement | null> {
    return Object.isNull(current) || Object.isNull(facts) ? null : new ShownElement(current.role,
      await this.kit.readNameAsync(this.page.viewId, current, this.options), RiskClassifier.isSecretField(facts.path));
  }

  private async askForElementAsync(): Promise<ToolRisk> {
    const { facts, shown, read, key, keys, modifiers, frame, page, activity, call, progress, focused, options } = this;
    const risk: ToolRisk = Object.isNull(facts) ? KeyApproval.classifyUnseen(read, key, keys) : RiskClassifier.classifyKey(key, facts.path, facts.form);
    const chord: string = [...modifiers, key].join(Resources.keyChordSeparator);
    const details: IPermissionDetail[] = [
      PermissionCards.page(frame.url, facts?.page.title ?? null),
      { label: Resources.keyLabel, kind: PermissionDetailKind.Text, value: chord }
    ];
    if (!Object.isNull(shown) && !Object.isNull(facts))
      details.push(...PermissionCards.element(facts, shown));
    if (!Object.isNull(facts) && RiskClassifier.submitsKey(key, facts.path))
      details.push(...PermissionCards.sends(facts));
    const canTakeOver: boolean = RiskClassifier.isSecretField(facts?.path ?? null) && !RiskClassifier.isSubmittingKey(key);
    if (page.isShared && canTakeOver)
      throw new SecretInSharedTabException();
    await this.kit.askAsync(activity, call, ToolKit.request(Resources.pressKeyAction, PermissionCards.keyTitle(facts, key, chord, frame.origin), frame.origin, details, risk,
      ToolKit.actingOptions(risk, canTakeOver)), progress, Object.isNull(focused) ? null : async () => {
      const handing: CallOptions = ToolKit.handingOver(options);
      await this.kit.confirmDocumentAsync(page.viewId, frame.documentId, handing);
      await this.kit.calls.sendAsync(page.viewId, Resources.focusMethod, { backendNodeId: focused }, handing);
    });
    return risk;
  }

  // With no focused element found through the document, a key that types or submits could reach a password field or submit a form unseen.
  private static classifyUnseen(read: FocusRead, key: string, keys: KeyPress): ToolRisk {
    return read.isFromDocument && (keys.down.type === Resources.keyDownType || Resources.activatingKeys.includes(key)) ? ToolRisk.High : ToolRisk.Medium;
  }

  public static async readFocusedAsync(kit: ToolKit, viewId: string, options: CallOptions): Promise<FocusRead> {
    try {
      return new FocusRead(AccessibilitySnapshot.findFocused(AccessibilitySnapshot.readNodes(
        await kit.calls.sendAsync(viewId, Resources.getFullAXTreeMethod, {}, options.withMaximumReplyBytes(BrowserLimits.maximumTreeReplyBytes))).nodes), false);
    }
    catch (error) {
      if (!(error instanceof ReplyTooLargeException))
        throw error;
      return new FocusRead(await new DomLookup(kit.calls).findFocusedAsync(viewId, options), true);
    }
  }
}
