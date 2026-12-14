/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageShareRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.ts";
import { TargetChoice } from "../models/target-choice.ts";
import { PageAnswers } from "./page-answers.ts";

// The arguments of the rows that share a page: the app's own `session` and `agentName`, and the tab row's `instance`, which the window
// merges in for one of the module's page documents.
export class ShareTabArguments {
  public static read(commandArguments: JsonValue): PageShareRequest | null {
    if (!PageAnswers.isObject(commandArguments))
      return null;
    if ("targetId" in commandArguments || "targetLabel" in commandArguments)
      return null;
    const { document, instance, session, agentName } = commandArguments;
    if (!Object.isUndefined(document) && document !== Resources.pageDocument)
      return null;
    if (!Object.isString(instance) || !Resources.instancePattern.test(instance))
      return null;
    if (!Object.isString(session) || session === "" || session.length > Resources.maximumSessionLength)
      return null;
    if (!Object.isString(agentName) || agentName.length > Resources.maximumAgentNameLength)
      return null;
    return new PageShareRequest(instance, session, agentName);
  }

  public static target(value: JsonValue): TargetChoice | null {
    if (!PageAnswers.isObject(value) || Object.isNull(this.readInstance(value))
      || Object.keys(value).some(key => !["tabGroup", "document", "instance", "targetId", "targetLabel"].includes(key)))
      return null;
    const { targetId, targetLabel } = value;
    if (!Object.isString(targetId) || !Resources.instancePattern.test(targetId)
      || !Object.isString(targetLabel) || !targetLabel.trim() || targetLabel.length > Resources.maximumAgentNameLength)
      return null;
    return new TargetChoice(targetId, targetLabel);
  }

  public static readInstance(commandArguments: JsonValue): string | null {
    if (!PageAnswers.isObject(commandArguments))
      return null;
    const { document, instance } = commandArguments;
    if (!Object.isUndefined(document) && document !== Resources.pageDocument)
      return null;
    return Object.isString(instance) && Resources.instancePattern.test(instance) ? instance : null;
  }
}
