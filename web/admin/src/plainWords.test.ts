// Plain words (UX1, ADR-0063 decision UD1 and principle 4): nothing the operator reads names the plan (C8.3, R71,
// D9.4, ADR-0062, LD18, Phase 68, prompt.md, §, and UX7: a bracketed code such as "(C11)") or calls a question an "activity". Those belong in code comments. The
// TypeScript parser reads every admin source file, so comments are skipped and only what can reach the screen is
// checked: string literals, template text and JSX text. The game's shared code (game-core, shared) is read too, for the
// plan references only: its messages and labels reach the admin (design rules, check results, curve names). A
// contract's "$comment" never reaches the screen, and generated files repeat the contracts. A message from the server
// is not checked here; the admin journey (e2e/local/admin.spec.ts) checks what is on screen. The parser is
// oxc's, through rolldown (Vite's bundler), since TypeScript 7 has no JavaScript API.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parseSync } from "rolldown/utils";
import { describe, expect, it } from "vitest";

const ROOT = __dirname;
const PLAN_REF =
  /\((?:[A-Z]{1,2}\d{1,3}[a-z]?)(?:[,;] ?[A-Z]{1,2}\d{1,3}[a-z]?)*\)|(?<![\w-])(?:[A-Z]\d+(?:\.\d+)+[a-z]?|R\d{2,3}|ADR-\d{4}|(?:LD|AB|AS|MG|YG|AM|UX|PS|AL|SC)\d{1,2}|Phase \d{2,}|Gate [A-Z]\b|prompt\.md|§)(?!\w)/u;
// "activity" as a word in a sentence (a string with a space in it, or JSX text): not page keys such as "activities".
const ACTIVITY = /\b[Aa]ctivit(?:y|ies)\b/u;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "dev" || name === "testing" || name === "node_modules" ? [] : sources(path);
    return /\.tsx?$/u.test(name) && !/\.test\.tsx?$/u.test(name) && !/generated/u.test(name) ? [path] : [];
  });
}

/** Every piece of text in a file that could be shown: string literals, template text and JSX text, with its line. */
type Node = { readonly type?: string; readonly start?: number; readonly value?: unknown; readonly [key: string]: unknown };

function texts(path: string): { line: number; text: string; jsx: boolean }[] {
  const source = readFileSync(path, "utf8");
  const parsed = parseSync(path, source);
  expect(parsed.errors, path).toEqual([]);
  const lineOf = (offset: number) => source.slice(0, offset).split("\n").length;
  const found: { line: number; text: string; jsx: boolean }[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (node === null || typeof node !== "object") return;
    const n = node as Node;
    if (n.type === "ImportDeclaration" || n.type === "ExportAllDeclaration" || n.type === "TSImportType") return;
    if (n.type === "ExportNamedDeclaration" && n.source !== null && n.source !== undefined) return;
    if (n.type === "Property" && (n.key as Node | undefined)?.value === "$comment") return;
    const line = lineOf(n.start ?? 0);
    if (n.type === "JSXText" && typeof n.value === "string") found.push({ line, text: n.value, jsx: true });
    else if (n.type === "Literal" && typeof n.value === "string") found.push({ line, text: n.value, jsx: false });
    else if (n.type === "TemplateElement") {
      const value = n.value as { cooked?: string | null; raw?: string } | undefined;
      found.push({ line, text: value?.cooked ?? value?.raw ?? "", jsx: false });
    }
    for (const [key, child] of Object.entries(n)) if (key !== "parent") visit(child);
  };
  visit(parsed.program);
  return found;
}

const FILES = sources(ROOT);
// A file the contracts generate (its first line says so) repeats them: where its text is shown, the admin takes the
// codes out (plainText.ts, UX7).
const generated = (path: string) => readFileSync(path, "utf8").startsWith("// GENERATED");
const SHARED = [...sources(join(ROOT, "../../game-core/src")), ...sources(join(ROOT, "../../shared/src"))].filter((p) => !generated(p));

describe("plain words in the admin", () => {
  it("reads every admin source file, and the game's shared code", () => {
    expect(FILES.length).toBeGreaterThan(50);
    expect(SHARED.length).toBeGreaterThan(50);
  });

  it("never names the plan in text the operator can see", () => {
    const hits = [...FILES, ...SHARED].flatMap((path) =>
      texts(path)
        .filter((t) => PLAN_REF.test(t.text))
        .map((t) => `${relative(ROOT, path)}:${t.line}: ${t.text.trim().slice(0, 100)}`),
    );
    expect(hits).toEqual([]);
  });

  it("says question, never activity, in text the operator can see", () => {
    const hits = FILES.flatMap((path) =>
      texts(path)
        .filter((t) => (t.jsx || /\s/u.test(t.text.trim())) && ACTIVITY.test(t.text))
        .map((t) => `${relative(ROOT, path)}:${t.line}: ${t.text.trim().slice(0, 100)}`),
    );
    expect(hits).toEqual([]);
  });
});
