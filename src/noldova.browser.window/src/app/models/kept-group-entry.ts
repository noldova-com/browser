/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { KeptTabGroup } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";
import { NewPageEntry } from "./new-page-entry.ts";

// A closed group as the new tab page and the menu show it.
export class KeptGroupEntry {
  public readonly id: string;
  public readonly name: string;
  public readonly color: string;
  public readonly count: number;
  public readonly keptAt: number;
  public readonly pages: readonly NewPageEntry[];

  public constructor(group: KeptTabGroup, images: ReadonlyMap<string, string>) {
    this.id = group.id;
    this.name = group.name === "" ? Resources.unnamedGroup : group.name;
    this.color = Resources.groupColors[group.color] ?? Resources.unknownGroupColor;
    this.count = group.pages.length;
    this.keptAt = group.keptAt;
    this.pages = group.pages.map(t => NewPageEntry.of(t, images));
  }
}
