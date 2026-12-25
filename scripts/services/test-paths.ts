/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { globSync } from "node:fs";
import path from "node:path";

import { Resources } from "../resources.ts";

export class TestPaths {
  private readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  /** Each path that would run no test, where the runners themselves skip it without a word as long as another one matches. */
  public findUnmatched(paths: readonly string[]): readonly string[] {
    return paths.filter(t => !(t.startsWith(Resources.windowSpecPrefix) ? this.matchesWindow(t.slice(Resources.windowSpecPrefix.length)) : this.matchesRoot(t)));
  }

  // Angular's `--include` takes a whole file, a folder or a glob, from the window package's folder.
  private matchesWindow(spec: string): boolean {
    const folder = spec.endsWith(Resources.posixSeparator) ? spec : `${spec}${Resources.posixSeparator}`;
    const pattern = spec.endsWith(Resources.lookSpecSuffix) ? Resources.windowLookPattern : Resources.windowUnitPattern;
    return this.list([pattern], path.join(this.root, Resources.windowFolder)).some(t => t === spec || t.startsWith(folder) || path.posix.matchesGlob(t, spec));
  }

  // Vitest takes any part of a test file's path, whatever its case, with an optional line.
  private matchesRoot(filter: string): boolean {
    const file = filter.replace(Resources.lineSuffixPattern, "");
    const part = (path.isAbsolute(file) ? TestPaths.normalize(path.relative(this.root, file)) : path.posix.normalize(file)).toLowerCase();
    return this.list(Resources.rootTestPatterns, this.root).some(t => t.toLowerCase().includes(part));
  }

  private list(patterns: readonly string[], folder: string): readonly string[] {
    return globSync(patterns, { cwd: folder }).map(t => TestPaths.normalize(t));
  }

  private static normalize(file: string): string {
    return file.replaceAll(Resources.windowsSeparator, Resources.posixSeparator);
  }
}
