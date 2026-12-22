/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { type IPermissionAnswerer, PermissionDecision, PermissionOption, type PermissionQuestion } from "@noldova/desktop.runtime";

import { AskedQuestion } from "./asked-question.js";
import { Resources } from "./resources.js";

export class PlannedAnswers implements IPermissionAnswerer {
  private static readonly ANSWERS: readonly string[] = [Resources.allowAlwaysAnswer, Resources.allowOnceAnswer, Resources.denyAnswer,
    Resources.denyAlwaysAnswer, Resources.waitAnswer];
  // A question no test planned an answer for is denied, the double's safe default, so an unplanned request never goes ahead.
  private static readonly UNPLANNED_ANSWER: string = Resources.denyAnswer;

  public readonly supportsPersonOnly: boolean = true;
  private readonly plans: Map<string, string[]> = new Map();
  private asked: AskedQuestion[] = [];

  public plan(action: string, answer: string): void {
    if (!PlannedAnswers.ANSWERS.includes(answer))
      throw new ArgumentException(Resources.formatUnknownAnswer(answer), Resources.answerField);
    this.plans.set(action, [...this.plans.get(action) ?? [], answer]);
  }

  public takeAsked(): readonly AskedQuestion[] {
    const asked = this.asked;
    this.asked = [];
    return asked;
  }

  public async answerAsync(question: PermissionQuestion, signal: AbortSignal): Promise<PermissionDecision> {
    const planned = this.plans.get(question.request.action) ?? [];
    const answer = planned.shift() ?? PlannedAnswers.UNPLANNED_ANSWER;
    if (answer === Resources.waitAnswer)
      return this.waitAsync(question, signal);
    const decision = PlannedAnswers.decide(answer, question.request.options);
    this.asked.push(new AskedQuestion(question, decision));
    return decision;
  }

  // Stands for a card nobody answers: it is asked with no decision, and asked again as withdrawn once the signal takes it away, as an
  // app's card goes away.
  private async waitAsync(question: PermissionQuestion, signal: AbortSignal): Promise<PermissionDecision> {
    this.asked.push(new AskedQuestion(question, null));
    if (!signal.aborted)
      await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
    this.asked.push(new AskedQuestion(question, PermissionDecision.Withdrawn));
    return PermissionDecision.Withdrawn;
  }

  private static decide(answer: string, options: readonly PermissionOption[]): PermissionDecision {
    if (answer === Resources.allowAlwaysAnswer && options.includes(PermissionOption.AllowAlways))
      return PermissionDecision.AllowedAlways;
    if (answer === Resources.denyAlwaysAnswer && options.includes(PermissionOption.DenyAlways))
      return PermissionDecision.DeniedAlways;
    if ((answer === Resources.allowAlwaysAnswer || answer === Resources.allowOnceAnswer) && options.includes(PermissionOption.AllowOnce))
      return PermissionDecision.AllowedOnce;
    return PermissionDecision.Denied;
  }
}
