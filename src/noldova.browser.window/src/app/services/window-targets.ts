/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageSharesMalformedException } from "../exceptions/page-shares-malformed.exception.ts";
import { TargetTab } from "../models/target-tab.ts";
import { PageAnswers } from "./page-answers.ts";

export class WindowTargets {
  private readonly context: IWindowPartContext;
  private readonly stop: () => void;
  private readonly changed: (before: ReadonlyMap<string, TargetTab>) => void;
  private readonly current = signal<ReadonlyMap<string, TargetTab>>(new Map());
  private pending: Promise<boolean> | null = null;
  private dirty: boolean = false;
  private closed: boolean = false;

  public readonly tabs = this.current.asReadonly();

  public constructor(context: IWindowPartContext, changed: (before: ReadonlyMap<string, TargetTab>) => void) {
    this.context = context;
    this.changed = changed;
    this.stop = context.onEvent(BrowserEvents.targetSharesChanged, () => void this.refreshAsync());
  }

  public refreshAsync(): Promise<boolean> {
    this.dirty = true;
    this.pending ??= this.readAsync();
    return this.pending;
  }

  public close(): void {
    this.closed = true;
    this.stop();
    this.current.set(new Map());
  }

  // A notification during a read invalidates that response, even across a runtime restart.
  private async readAsync(): Promise<boolean> {
    try {
      while (this.dirty && !this.closed) {
        this.dirty = false;
        let tabs: Map<string, TargetTab>;
        try {
          tabs = WindowTargets.read(await this.context.requestAsync(BrowserMethods.readTargetShares, null));
        }
        catch (error) {
          if (this.dirty)
            continue;
          this.context.log(Resources.formatSharesNotRead(error));
          return false;
        }
        if (this.dirty || this.closed)
          continue;
        const before = this.current();
        this.current.set(tabs);
        this.changed(before);
      }
      return !this.closed;
    }
    finally {
      this.pending = null;
    }
  }

  private static read(value: JsonValue): Map<string, TargetTab> {
    if (!PageAnswers.isObject(value) || Object.keys(value).length !== 4)
      throw new PageSharesMalformedException("snapshot");
    const { version, epoch, revision, tabs } = value;
    if (version !== 1 || typeof epoch !== "string" || !Resources.instancePattern.test(epoch)
      || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(tabs))
      throw new PageSharesMalformedException("snapshot");
    const result = new Map<string, TargetTab>();
    for (const row of tabs) {
      const tab = new TargetTab(epoch, row);
      if (result.has(tab.instance))
        throw new PageSharesMalformedException("tabs");
      result.set(tab.instance, tab);
    }
    return result;
  }
}
