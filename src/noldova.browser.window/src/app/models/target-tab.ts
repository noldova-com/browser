/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { PageSharesMalformedException } from "../exceptions/page-shares-malformed.exception.ts";
import { PageAnswers } from "../services/page-answers.ts";
import { TargetRecipient } from "./target-recipient.ts";

export class TargetTab {
  public readonly epoch: string;
  public readonly instance: string;
  public readonly generation: number;
  public readonly recipient: TargetRecipient | null;

  public constructor(epoch: string, value: JsonValue) {
    if (!PageAnswers.isObject(value) || Object.keys(value).length !== 3)
      throw new PageSharesMalformedException("tabs");
    const { instance, generation, recipient } = value;
    if (!Object.isString(instance) || !Resources.instancePattern.test(instance)
      || !Object.isNumber(generation) || !Number.isSafeInteger(generation) || generation < 0)
      throw new PageSharesMalformedException("tabs");
    this.epoch = epoch;
    this.instance = instance;
    this.generation = generation;
    if (Object.isNull(recipient)) {
      this.recipient = null;
      return;
    }
    if (Object.isUndefined(recipient) || !PageAnswers.isObject(recipient) || Object.keys(recipient).length !== 4)
      throw new PageSharesMalformedException("recipient");
    const { kind, shareId, targetId, targetLabel } = recipient;
    if (kind !== "target" || !Object.isString(shareId) || !Resources.instancePattern.test(shareId)
      || !Object.isString(targetId) || !Resources.instancePattern.test(targetId)
      || !Object.isString(targetLabel) || !targetLabel.trim() || targetLabel.length > Resources.maximumAgentNameLength)
      throw new PageSharesMalformedException("recipient");
    this.recipient = new TargetRecipient(shareId, targetId, targetLabel);
  }

  public toJson(): JsonObject {
    return { version: 1, epoch: this.epoch, instance: this.instance, generation: this.generation };
  }
}
