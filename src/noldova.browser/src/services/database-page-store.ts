/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageRecord } from "@noldova/browser.protocol";
import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";

export class DatabasePageStore {
  public static readonly migrations: readonly Migration[] = [
    { id: Resources.pagesMigrationId, statements: [Resources.createPagesTable] },
    { id: Resources.pageAgentMigrationId, statements: [Resources.addPageAgentColumn] }
  ];

  public static readonly imageMigration: Migration = { id: Resources.pageImageMigrationId, statements: [Resources.addPageImageColumn] };

  public static readonly titleMigration: Migration = { id: Resources.pageTitleMigrationId, statements: [Resources.addPageTitleColumn] };

  public static readonly ledMigration: Migration = { id: Resources.pageLedMigrationId, statements: [Resources.addPageLedColumn] };

  private readonly database: IModuleDatabase;
  private readonly pendingAgents: Map<string, string> = new Map<string, string>();

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public read(instance: string): PageRecord | null {
    const row: Record<string, unknown> | undefined = this.database.read(Resources.readPageStatement, instance);
    if (Object.isUndefined(row))
      return null;
    const image: unknown = row[Resources.imageColumn];
    const title: unknown = row[Resources.titleColumn];
    return new PageRecord(instance, String(row[Resources.profileKeyColumn]), String(row[Resources.urlColumn]), Object.isString(image) ? image : undefined,
      Object.isString(title) ? title : undefined, Number(row[Resources.ledColumn]) === 1);
  }

  // The instances of the workspace's pages.
  public readInstancesOf(profileKey: string): readonly string[] {
    return this.database.readAll(Resources.readPagesOfStatement, profileKey).map(t => String(t[Resources.instanceColumn]));
  }

  public write(record: PageRecord): void {
    this.database.run(Resources.writePageStatement, record.instance, record.profileKey, record.url, this.pendingAgents.get(record.instance) ?? null,
      record.image ?? null, Object.isUndefined(record.title) ? null : Visit.titleOf(record.title), Number(record.isLed === true));
    this.pendingAgents.delete(record.instance);
  }

  public readAgent(instance: string): string | null {
    const agentName: unknown = this.database.read(Resources.readPageAgentStatement, instance)?.[Resources.agentNameColumn];
    return typeof agentName === "string" ? agentName : null;
  }

  public writeAgent(instance: string, agentName: string): void {
    if (Number(this.database.run(Resources.writePageAgentStatement, agentName, instance).changes) > 0)
      this.pendingAgents.delete(instance);
    else
      this.pendingAgents.set(instance, agentName);
  }

  public clearImages(profileKey: string): void {
    this.database.run(Resources.clearImagesStatement, profileKey);
  }

  public delete(instance: string): void {
    this.database.run(Resources.deletePageStatement, instance);
    this.pendingAgents.delete(instance);
  }
}
