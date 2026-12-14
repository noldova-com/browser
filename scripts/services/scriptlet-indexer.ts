/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inflateRawSync } from "node:zlib";

import ts from "typescript";

import type { IndexedFile } from "../models/indexed-file.ts";
import type { IndexedScriptlet } from "../models/indexed-scriptlet.ts";
import { Resources } from "../resources.ts";

// Finds where an archive of uBlock Origin holds each scriptlet, from the syntax of its files alone, and runs none of its code.
export class ScriptletIndexer {
  private readonly bytes: Buffer;
  private readonly offsets: Map<string, IndexedFile> = new Map<string, IndexedFile>();
  private readonly sources: Map<string, ts.SourceFile> = new Map<string, ts.SourceFile>();
  private readonly names: Map<ts.Node, string> = new Map<ts.Node, string>();

  public constructor(bytes: Buffer) {
    this.bytes = bytes;
    this.readDirectory();
  }

  public index(): string {
    const registrations: readonly ts.CallExpression[] = [...this.offsets.keys()]
      .filter(t => t.startsWith(Resources.scriptletFolder) && t.endsWith(Resources.scriptExtension))
      .toSorted()
      .flatMap(t => ScriptletIndexer.registrationsIn(this.sourceOf(t)));
    for (const registration of registrations)
      this.names.set(this.functionOf(registration), ScriptletIndexer.textOf(ScriptletIndexer.field(registration, "name")));
    const scriptlets: readonly IndexedScriptlet[] = registrations.map(t => this.describe(t));
    const paths: readonly string[] = [...new Set(scriptlets.map(t => t.file))].toSorted();
    const files: readonly string[] = paths.map(t => JSON.stringify({ path: t, ...this.offsets.get(t) }));
    const lines: readonly string[] = scriptlets.map(t => JSON.stringify({ ...t, file: paths.indexOf(t.file) }));
    return `{\n  "files": [\n    ${files.join(",\n    ")}\n  ],\n  "scriptlets": [\n    ${lines.join(",\n    ")}\n  ]\n}\n`;
  }

  private describe(registration: ts.CallExpression): IndexedScriptlet {
    const declaration: ts.Node = this.functionOf(registration);
    const file: ts.SourceFile = declaration.getSourceFile();
    const world: ts.Expression | null = ScriptletIndexer.field(registration, "world");
    const modifiers: readonly ts.Node[] = ts.canHaveModifiers(declaration) ? ts.getModifiers(declaration) ?? [] : [];
    const exported: ts.Node | undefined = modifiers.find(t => t.kind === ts.SyntaxKind.ExportKeyword);
    return {
      name: ScriptletIndexer.textOf(ScriptletIndexer.field(registration, "name")),
      aliases: ScriptletIndexer.elementsOf(ScriptletIndexer.field(registration, "aliases")).map(t => ScriptletIndexer.textOf(t)),
      dependencies: ScriptletIndexer.elementsOf(ScriptletIndexer.field(registration, "dependencies")).map(t => this.dependencyOf(t)),
      ...(world === null ? {} : { world: ScriptletIndexer.textOf(world) }),
      ...(ScriptletIndexer.field(registration, "requiresTrust")?.kind === ts.SyntaxKind.TrueKeyword ? { requiresTrust: true } : {}),
      file: file.fileName,
      start: exported === undefined ? declaration.getStart(file) : exported.end + file.text.slice(exported.end).search(/\S/u),
      end: declaration.end
    };
  }

  private dependencyOf(node: ts.Expression): string {
    if (ts.isStringLiteralLike(node))
      return node.text;
    const name: string | undefined = this.names.get(this.declarationOf(node.getSourceFile(), ScriptletIndexer.identifierOf(node)));
    if (name === undefined)
      throw new TypeError(`${node.getText()} in ${node.getSourceFile().fileName} isn't registered.`);
    return name;
  }

  private functionOf(registration: ts.CallExpression): ts.Node {
    const [first]: readonly ts.Expression[] = registration.arguments;
    const name: string = first !== undefined && ts.isIdentifier(first) ? first.text : ScriptletIndexer.identifierOf(ScriptletIndexer.field(registration, "fn"));
    return this.declarationOf(registration.getSourceFile(), name);
  }

  // Follows a name through imports and plain constants to the function or class it stands for.
  private declarationOf(file: ts.SourceFile, name: string): ts.Node {
    for (const statement of file.statements) {
      if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name?.text === name)
        return statement;
      if (ts.isVariableStatement(statement))
        for (const { name: variable, initializer } of statement.declarationList.declarations)
          if (ts.isIdentifier(variable) && variable.text === name && initializer !== undefined && ts.isIdentifier(initializer))
            return this.declarationOf(file, initializer.text);
      const bindings: ts.NamedImportBindings | undefined = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : undefined;
      if (ts.isImportDeclaration(statement) && bindings !== undefined && ts.isNamedImports(bindings))
        for (const element of bindings.elements)
          if (element.name.text === name)
            return this.declarationOf(this.sourceOf(new URL(ScriptletIndexer.textOf(statement.moduleSpecifier), `file:///${file.fileName}`).pathname.slice(1)),
              (element.propertyName ?? element.name).text);
    }
    throw new TypeError(`${file.fileName} declares no ${name}.`);
  }

  private sourceOf(path: string): ts.SourceFile {
    const known: ts.SourceFile | undefined = this.sources.get(path);
    if (known !== undefined)
      return known;
    const file: IndexedFile | undefined = this.offsets.get(path);
    if (file === undefined)
      throw new TypeError(`The archive has no ${path}.`);
    const text: string = new TextDecoder().decode(inflateRawSync(this.bytes.subarray(file.offset, file.offset + file.length)));
    const source: ts.SourceFile = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    this.sources.set(path, source);
    return source;
  }

  // The archive's own directory is at its end, and each entry's bytes follow a header whose length it doesn't give.
  private readDirectory(): void {
    const end: number = this.bytes.lastIndexOf(Resources.zipEndMark);
    let entry: number = this.bytes.readUInt32LE(end + 16);
    for (let left: number = this.bytes.readUInt16LE(end + 10); left > 0; left--) {
      const nameLength: number = this.bytes.readUInt16LE(entry + 28);
      const path: string = this.bytes.toString("utf8", entry + 46, entry + 46 + nameLength);
      const header: number = this.bytes.readUInt32LE(entry + 42);
      if (this.bytes.readUInt16LE(entry + 10) === Resources.zipDeflated)
        this.offsets.set(path, {
          offset: header + 30 + this.bytes.readUInt16LE(header + 26) + this.bytes.readUInt16LE(header + 28), length: this.bytes.readUInt32LE(entry + 20)
        });
      entry += 46 + nameLength + this.bytes.readUInt16LE(entry + 30) + this.bytes.readUInt16LE(entry + 32);
    }
  }

  private static registrationsIn(file: ts.SourceFile): readonly ts.CallExpression[] {
    return file.statements.flatMap(t => ts.isExpressionStatement(t) && ts.isCallExpression(t.expression)
      && Resources.scriptletRegistrations.includes(t.expression.expression.getText()) ? [t.expression] : []);
  }

  private static field(registration: ts.CallExpression, name: string): ts.Expression | null {
    const details: ts.Expression | undefined = registration.arguments.at(-1);
    if (details === undefined || !ts.isObjectLiteralExpression(details))
      throw new TypeError(`${registration.getText()} gives no details.`);
    const property: ts.ObjectLiteralElementLike | undefined = details.properties.find(t => t.name?.getText() === name);
    return property !== undefined && ts.isPropertyAssignment(property) ? property.initializer : null;
  }

  private static elementsOf(node: ts.Expression | null): readonly ts.Expression[] {
    return node !== null && ts.isArrayLiteralExpression(node) ? node.elements : [];
  }

  private static identifierOf(node: ts.Expression | null): string {
    if (node === null || !ts.isIdentifier(node))
      throw new TypeError(`${node?.getText()} isn't a name.`);
    return node.text;
  }

  private static textOf(node: ts.Expression | null): string {
    if (node === null || !ts.isStringLiteralLike(node))
      throw new TypeError(`${node?.getText()} isn't a text.`);
    return node.text;
  }
}
