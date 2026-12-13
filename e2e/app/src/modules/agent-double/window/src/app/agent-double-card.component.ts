/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, type WritableSignal, signal } from "@angular/core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { PermissionCardComponent, PermissionEffect, PermissionOption, PermissionRequest, PermissionRequester, PermissionRisk, PermissionScope }
  from "@noldova/ui.components.angular";

// A module's permission request as an app's card shows it, drawn with the kit's card the way TeamRun draws one: the title as the heading,
// each detail as "label: value", and the module's labels for the available choices.
@Component({
  selector: "nol-agent-double-card",
  imports: [PermissionCardComponent],
  template: "@if (request(); as request) { <div class=\"card\"><nol-permission-card [request]=\"request\" /></div> }",
  styles: ":host { display: block; height: 100%; overflow: auto; } .card { box-sizing: border-box; max-width: 34rem; padding: 1rem; }"
})
export class AgentDoubleCardComponent {
  private static readonly shown: WritableSignal<PermissionRequest | null> = signal(null);
  private static readonly RISKS: Readonly<Record<string, PermissionRisk>> = {
    Low: PermissionRisk.Low, Medium: PermissionRisk.Medium, High: PermissionRisk.High
  };

  protected readonly request: Signal<PermissionRequest | null> = AgentDoubleCardComponent.shown.asReadonly();

  public static show(asked: JsonValue): void {
    const question: JsonReader = JsonReader.fromValue(asked);
    const options: readonly string[] = question.readStringArray("options");
    const labels = question.readObject("labels");
    const allowOnce = labels.readNullableString("allowOnce") ?? "Allow once";
    const allowAlways = labels.readNullableString("allowAlways");
    const shown: PermissionOption[] = [];
    if (options.includes("AllowOnce"))
      shown.push(new PermissionOption("allowOnce", allowOnce, PermissionEffect.Allow, PermissionScope.Once));
    if (options.includes("AllowAlways") && !Object.isNull(allowAlways))
      shown.push(new PermissionOption("allowAlways", allowAlways, PermissionEffect.Allow, PermissionScope.Always));
    shown.push(new PermissionOption("deny", "Deny", PermissionEffect.Deny, PermissionScope.Once));
    const details: string = question.readObjectArray("details").map(t => `${t.readString("label")}: ${t.readString("value")}`).join("\n");
    const requester: PermissionRequester = new PermissionRequester(question.readString("agentName"), "Teammate");
    const risk: PermissionRisk | undefined = AgentDoubleCardComponent.RISKS[question.readString("risk")];
    if (Object.isUndefined(risk))
      throw new RangeError(`The card double has no risk ${question.readString("risk")}.`);
    AgentDoubleCardComponent.shown.set(new PermissionRequest(String(question.readValue("id")), requester, question.readString("title"), risk,
      { details, options: shown }));
  }
}
