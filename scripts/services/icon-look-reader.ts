/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { glob, readFile } from "node:fs/promises";
import path from "node:path";

import { BindingType, parseTemplate, type TmplAstElement, TmplAstRecursiveVisitor, tmplAstVisitAll } from "@angular/compiler";

interface IStyleRule {
  readonly selectors: readonly string[];
  readonly values: ReadonlyMap<string, string>;
}

interface IStyledElement {
  readonly tag: string;
  readonly classes: ReadonlySet<string>;
  readonly optionalClasses: ReadonlySet<string>;
  readonly hasOwnColor: boolean;
}

// Reads the components' templates and styles, and finds the icons that take another color or size than the shared components'.
export class IconLookReader extends TmplAstRecursiveVisitor {
  private static readonly ICON_CLASSES: ReadonlySet<string> = new Set(["material-symbols-rounded", "ms", "octicon"]);
  private static readonly HOST: string = ":host";
  private static readonly AROUND: string = "of the text around it";
  private static readonly BUTTON_ICON: string = "nolButtonIcon";
  private static readonly KIT_SIZES: ReadonlySet<string> = new Set(["var(--nol-icon)", "var(--nol-empty-icon)"]);
  private static readonly SIZE_PROPERTIES: readonly string[] = ["width", "height", "font-size"];
  // The kit's icon color, and the colors that say something: a state, a warning, an error, an agent or an author.
  private static readonly GOOD_COLORS: RegExp = /^var\(--nol-(?:icon-color|status-[a-z]+|warning|error|accent|author-\d+)\)$/u;

  private readonly component: string;
  private readonly rules: readonly IStyleRule[];
  private readonly path: IStyledElement[] = [{ tag: IconLookReader.HOST, classes: new Set(), optionalClasses: new Set(), hasOwnColor: false }];
  private readonly found: Set<string> = new Set();

  private constructor(component: string, rules: readonly IStyleRule[]) {
    super();
    this.component = component;
    this.rules = rules;
  }

  // Each finding names the component, the icon's classes and glyph, and the value that isn't the kit's.
  public static async findAsync(root: string): Promise<readonly string[]> {
    const found: string[] = [];
    for await (const file of glob("src/*/src/**/*.component.ts", { cwd: root })) {
      const source: string = await readFile(path.join(root, file), "utf8");
      const folder: string = path.join(root, path.dirname(file));
      const template: string | undefined = /templateUrl: "([^"]+)"/u.exec(source)?.[1];
      if (template === undefined)
        continue;
      const styles: readonly string[] = [...(/styleUrls?: (?:"[^"]+"|\[[^\]]*\])/u.exec(source)?.[0] ?? "").matchAll(/"([^"]+)"/gu)].map(t => t[1] ?? "");
      const css: readonly string[] = await Promise.all(styles.map(t => readFile(path.join(folder, t), "utf8")));
      found.push(...IconLookReader.find(path.basename(file, ".component.ts"), await readFile(path.join(folder, template), "utf8"), css.join("\n")));
    }
    return found.toSorted();
  }

  public static find(component: string, template: string, css: string): readonly string[] {
    const parsed = parseTemplate(template, `${component}.component.html`);
    if ((parsed.errors ?? []).length > 0)
      throw new Error(`The template of ${component} can't be read.`);
    const reader: IconLookReader = new IconLookReader(component, IconLookReader.readRules(css.replace(/\/\*[\s\S]*?\*\//gu, ""), []));
    tmplAstVisitAll(reader, parsed.nodes);
    return [...reader.found];
  }

  public override visitElement(element: TmplAstElement): void {
    const optionalClasses: ReadonlySet<string> = new Set(element.inputs.filter(t => t.type === BindingType.Class).map(t => t.name));
    this.path.push({
      tag: element.name.replace(/^:\w+:/u, ""),
      classes: new Set([...element.attributes.filter(t => t.name === "class").flatMap(t => t.value.split(/\s+/u)), ...optionalClasses]),
      optionalClasses,
      hasOwnColor: element.inputs.some(t => t.type === BindingType.Style && t.name === "color")
    });
    if (!element.attributes.some(t => t.name === IconLookReader.BUTTON_ICON))
      this.check(element);
    super.visitElement(element);
    this.path.pop();
  }

  private check(element: TmplAstElement): void {
    const icon: IStyledElement | undefined = this.path.at(-1);
    if (icon === undefined || element.name === "img" || icon.classes.isDisjointFrom(IconLookReader.ICON_CLASSES))
      return;
    const glyph: string = /\{\{\s*([^}]*?)\s*\}\}/u.exec(element.sourceSpan.toString())?.[1] ?? "drawing";
    const names: string = [...icon.classes].filter(t => t !== "material-symbols-rounded" && t !== "ms").toSorted().map(t => `.${t}`).join("");
    const name: string = `${this.component} ${names === "" ? "" : `${names} `}(${glyph})`;
    for (const property of IconLookReader.SIZE_PROPERTIES)
      for (const value of this.valuesOf([property], this.path))
        if (!IconLookReader.KIT_SIZES.has(value))
          this.found.add(`${name}: ${property} ${value}`);
    // A class that comes and goes must not hide what the icon looks like without it.
    const ordinary: readonly IStyledElement[] = this.path.map(t => ({ ...t, classes: t.classes.difference(t.optionalClasses) }));
    for (const value of [...this.colorsOf(this.path), ...this.colorsOf(ordinary)])
      if (!IconLookReader.GOOD_COLORS.test(value))
        this.found.add(`${name}: color ${value}`);
  }

  // The colors the icon can have, from itself or else from the nearest element around it that sets one. Only a drawing is painted by its fill, a glyph's letters never are.
  private colorsOf(icon: readonly IStyledElement[]): readonly string[] {
    if (icon.at(-1)?.tag === "svg") {
      const fills: readonly string[] = this.valuesOf(["fill"], icon);
      if (fills.length === 0)
        return ["of a drawing without a fill"];
      const own: readonly string[] = fills.filter(t => t !== "currentcolor");
      if (own.length > 0)
        return own;
    }
    for (let length = icon.length; length > 0; length--) {
      const path: readonly IStyledElement[] = icon.slice(0, length);
      if (path.at(-1)?.hasOwnColor === true)
        return [];
      const isIcon: boolean = length === icon.length;
      const values: readonly string[] = this.valuesOf(["color"], path).filter(t => t !== "inherit" && t !== "currentcolor");
      if (values.length > 0)
        return isIcon || values.every(t => IconLookReader.GOOD_COLORS.test(t)) ? values : [IconLookReader.AROUND];
    }
    return [IconLookReader.AROUND];
  }

  private valuesOf(properties: readonly string[], path: readonly IStyledElement[]): readonly string[] {
    return this.rules.filter(t => t.selectors.some(u => IconLookReader.isMatch(u, path)))
      .flatMap(t => properties.map(u => t.values.get(u)).filter(u => u !== undefined));
  }

  private static readRules(css: string, parents: readonly string[]): readonly IStyleRule[] {
    const rules: IStyleRule[] = [];
    const values: Map<string, string> = new Map();
    let start: number = 0;
    for (let at = 0; at < css.length; at++)
      if (css[at] === ";") {
        IconLookReader.readValue(css.slice(start, at), values);
        start = at + 1;
      }
      else if (css[at] === "{") {
        const head: string = css.slice(start, at).trim();
        const end: number = IconLookReader.endOf(css, at);
        const body: string = css.slice(at + 1, end);
        if (!head.startsWith("@"))
          rules.push(...IconLookReader.readRules(body, IconLookReader.nest(IconLookReader.split(head, ","), parents)));
        else if (!head.includes("forced-colors: active") && !head.includes("keyframes"))
          rules.push(...IconLookReader.readRules(body, parents));
        at = end;
        start = end + 1;
      }
    IconLookReader.readValue(css.slice(start), values);
    return values.size === 0 || parents.length === 0 ? rules : [{ selectors: parents, values }, ...rules];
  }

  private static readValue(text: string, values: Map<string, string>): void {
    const colon: number = text.indexOf(":");
    if (colon > 0)
      values.set(text.slice(0, colon).trim(), text.slice(colon + 1).trim());
  }

  private static endOf(css: string, open: number): number {
    let depth: number = 0;
    for (let at = open; at < css.length; at++)
      if (css[at] === "{")
        depth++;
      else if (css[at] === "}" && --depth === 0)
        return at;
    throw new Error("A style's block has no end.");
  }

  private static nest(selectors: readonly string[], parents: readonly string[]): readonly string[] {
    return parents.length === 0 ? selectors : parents.flatMap(t => selectors.map(u => u.includes("&") ? u.replaceAll("&", t) : `${t} ${u}`));
  }

  // Splits at a separator outside parentheses and brackets.
  private static split(text: string, separator: string): readonly string[] {
    const parts: string[] = [""];
    let depth: number = 0;
    for (const letter of text.replace(/\s+/gu, " ")) {
      depth += "([".includes(letter) ? 1 : ")]".includes(letter) ? -1 : 0;
      if (letter === separator && depth === 0)
        parts.push("");
      else
        parts.push((parts.pop() ?? "") + letter);
    }
    return parts.map(t => t.trim()).filter(t => t !== "");
  }

  // Whether the rule reaches the last element of the path while nothing is under the pointer or focused.
  private static isMatch(selector: string, path: readonly IStyledElement[]): boolean {
    if (/::|:hover|:focus|:active|:disabled/u.test(selector.replace(/:not\([^)]*\)/gu, "")))
      return false;
    const parts: readonly string[] = IconLookReader.split(selector, " ");
    // What stands before a sibling combinator isn't around the element.
    return IconLookReader.isAround(parts.filter((t, i) => !"+~".includes(t) && !"+~".includes(parts[i + 1] ?? " ")), path);
  }

  private static isAround(parts: readonly string[], path: readonly IStyledElement[]): boolean {
    if (!IconLookReader.isSame(parts.at(-1) ?? "*", path.at(-1)))
      return false;
    if (parts.length === 1)
      return true;
    if (parts.at(-2) === ">")
      return IconLookReader.isAround(parts.slice(0, -2), path.slice(0, -1));
    return path.slice(0, -1).some((_, i) => IconLookReader.isAround(parts.slice(0, -1), path.slice(0, i + 1)));
  }

  private static isSame(part: string, element: IStyledElement | undefined): boolean {
    if (element === undefined)
      return false;
    if (element.tag === IconLookReader.HOST || part.startsWith(IconLookReader.HOST))
      return element.tag === IconLookReader.HOST && part.startsWith(IconLookReader.HOST);
    const choices: readonly (readonly string[])[] = [...part.matchAll(/:(?:is|where)\(([^()]*)\)/gu)].map(t => IconLookReader.split(t[1] ?? "", ","));
    const own: string = part.replace(/:[\w-]+\((?:[^()]|\([^()]*\))*\)|\[[^\]]*\]/gu, "");
    const tag: string | undefined = /^[a-z][\w-]*/u.exec(own)?.[0];
    return (tag === undefined || tag === element.tag)
      && [...own.matchAll(/\.([\w-]+)/gu)].every(t => element.classes.has(t[1] ?? ""))
      && choices.every(t => t.some(u => IconLookReader.isSame(u, element)));
  }
}
