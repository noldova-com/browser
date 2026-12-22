/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { type PermissionDecision, PermissionOption, type PermissionQuestion } from "@noldova/desktop.runtime";

export class AskedQuestion {
  public readonly question: PermissionQuestion;
  // Null while the question waits for an answer.
  public readonly decision: PermissionDecision | null;

  public constructor(question: PermissionQuestion, decision: PermissionDecision | null) {
    this.question = question;
    this.decision = decision;
  }

  public toJson(): JsonObject {
    const request = this.question.request;
    return {
      id: this.question.id,
      module: this.question.module,
      scope: this.question.scope,
      action: request.action,
      subject: request.subject ?? null,
      title: request.title,
      risk: request.risk,
      options: [...request.options],
      details: request.details.map(t => ({ label: t.label, value: t.value })),
      labels: {
        allowOnce: request.labels?.[PermissionOption.AllowOnce] ?? null,
        allowAlways: request.labels?.[PermissionOption.AllowAlways] ?? null,
        takeOver: request.labels?.[PermissionOption.TakeOver] ?? null
      },
      decision: this.decision
    };
  }
}
