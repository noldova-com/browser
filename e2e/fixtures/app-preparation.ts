/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { copyFile, cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { LockfileParts } from "./lockfile-parts.ts";
import { PackedPart } from "./packed-part.ts";
import { TestAppLayout } from "./test-app-layout.ts";

export class AppPreparation {
  private static readonly MODULE_PACKAGE: string = "@noldova/browser";
  private static readonly PART_FOLDERS: readonly string[] = ["noldova.browser", "noldova.browser.protocol", "noldova.browser.window"];
  private static readonly MANIFEST: string = "package.json";
  private static readonly LOCKFILE: string = "package-lock.json";
  private static readonly NPM_PATH_VARIABLE: string = "npm_execpath";
  private static readonly NO_NPM: string = "Run the preparation through npm run, which names npm's own script in npm_execpath.";
  private static readonly REFRESH_OPTION: string = "--refresh-lockfile";
  private static readonly INSTALL_FROM_LOCKFILE: readonly string[] = ["ci", "--ignore-scripts", "--no-audit", "--no-fund"];
  private static readonly INSTALL_AFRESH: readonly string[] = ["install", "--ignore-scripts", "--no-audit", "--no-fund"];

  private readonly npm: string;
  private readonly isRefresh: boolean;
  private readonly template: string;
  private readonly folder: string;

  private constructor(npm: string, isRefresh: boolean, template: string, folder: string) {
    this.npm = npm;
    this.isRefresh = isRefresh;
    this.template = template;
    this.folder = folder;
  }

  public static async runAsync(template: string, folder: string, steps: readonly (readonly string[])[], completeAsync: (version: string) => Promise<void> = () => Promise.resolve()): Promise<void> {
    const npm = process.env[AppPreparation.NPM_PATH_VARIABLE];
    if (npm === undefined || npm === "")
      throw new Error(AppPreparation.NO_NPM);
    await new AppPreparation(npm, process.argv.includes(AppPreparation.REFRESH_OPTION), template, folder).prepareAsync(steps, completeAsync);
  }

  private formatFailure(command: readonly string[], code: number | null): string {
    return `npm ${command.join(" ")} in ${this.folder} ended with ${code === null ? "no exit code" : `exit code ${code}`}.`;
  }

  private formatUnlisted(names: readonly string[]): string {
    return `The module's parts need ${names.join(", ")}, which the app's ${AppPreparation.MANIFEST} doesn't list; add each to ${path.join(this.template, AppPreparation.MANIFEST)}, since the lockfile holds no part and a relock would prune a package only the parts reach.`;
  }

  private async prepareAsync(steps: readonly (readonly string[])[], completeAsync: (version: string) => Promise<void>): Promise<void> {
    if (this.folder !== this.template)
      await cp(this.template, this.folder, { recursive: true, force: true, filter: t => !t.split(path.sep).includes("node_modules") });
    await copyFile(path.join(TestAppLayout.REPOSITORY_ROOT, "LICENSE"), path.join(this.folder, "LICENSE"));
    const parts = await Promise.all(AppPreparation.PART_FOLDERS.map(t => PackedPart.readAsync(path.join(TestAppLayout.REPOSITORY_ROOT, "src", t))));
    const template = JsonReader.parse(await readFile(path.join(this.template, AppPreparation.MANIFEST), "utf8"));
    const dependencies = template.readObject("dependencies").toJson();
    const archives = Object.fromEntries(parts.map(t => [t.name, t.fileSpecifier(this.folder)]));
    const unlisted = LockfileParts.findUnlisted(new Map(parts.map(t => [t.name, t.published])), dependencies);
    if (unlisted.length > 0)
      throw new Error(this.formatUnlisted(unlisted));
    const installed = { ...dependencies, ...archives };
    await this.writeManifestAsync(template.toJson(), installed);
    if (this.isRefresh) {
      await rm(path.join(this.folder, AppPreparation.LOCKFILE), { force: true });
      await this.runAsync(AppPreparation.INSTALL_AFRESH);
      await this.saveLockfileAsync(parts, dependencies);
    }
    else {
      await this.swapPartsAsync(parts, installed);
      await this.runAsync(AppPreparation.INSTALL_FROM_LOCKFILE);
    }
    const module = parts.find(t => t.name === AppPreparation.MODULE_PACKAGE);
    if (module === undefined)
      throw new Error(`No part folder holds ${AppPreparation.MODULE_PACKAGE}.`);
    await completeAsync(module.version);
    const pinned = { ...dependencies, [module.name]: module.version };
    await this.writeManifestAsync(template.toJson(), pinned);
    await this.pinLockfileAsync(pinned);
    for (const step of steps)
      await this.runAsync(step);
  }

  private async swapPartsAsync(parts: readonly PackedPart[], dependencies: JsonObject): Promise<void> {
    const file = path.join(this.folder, AppPreparation.LOCKFILE);
    const entries = new Map(parts.map(t => [t.name, LockfileParts.entry(t.published, t.fileSpecifier(this.folder))]));
    const lock = LockfileParts.withParts(JsonReader.parse(await readFile(file, "utf8")), entries, dependencies);
    await writeFile(file, `${JSON.stringify(lock, null, 2)}\n`);
  }

  private async saveLockfileAsync(parts: readonly PackedPart[], dependencies: JsonObject): Promise<void> {
    const lock = JsonReader.parse(await readFile(path.join(this.folder, AppPreparation.LOCKFILE), "utf8"));
    const saved = LockfileParts.withoutParts(lock, parts.map(t => t.name), dependencies);
    await writeFile(path.join(this.template, AppPreparation.LOCKFILE), `${JSON.stringify(saved, null, 2)}\n`);
  }

  private async writeManifestAsync(template: JsonObject, dependencies: JsonObject): Promise<void> {
    await writeFile(path.join(this.folder, AppPreparation.MANIFEST), `${JSON.stringify({ ...template, dependencies }, null, 2)}\n`);
  }

  private async pinLockfileAsync(dependencies: JsonObject): Promise<void> {
    const file = path.join(this.folder, AppPreparation.LOCKFILE);
    const lock = JsonReader.parse(await readFile(file, "utf8"));
    const packages = lock.readObject("packages");
    const root = packages.readObject("").toJson();
    await writeFile(file, `${JSON.stringify({ ...lock.toJson(), packages: { ...packages.toJson(), "": { ...root, dependencies } } }, null, 2)}\n`);
  }

  private async runAsync(command: readonly string[]): Promise<void> {
    const child = spawn(process.execPath, [this.npm, ...command], { cwd: this.folder, stdio: "inherit" });
    const code = await new Promise<number | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", resolve);
    });
    if (code !== 0)
      throw new Error(this.formatFailure(command, code));
  }
}
