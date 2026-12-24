import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Result, TaggedError, panic } from "better-result";

export type Comment = { line: number; fullLine: boolean; text: string };
type Span = { readonly start: number; readonly end: number };
type TemplateScan = { readonly end: number; readonly opensExpression: boolean };
type Language = "script" | "solidity" | "rust" | "toml" | "yaml";
type Entry = { path: string; now: number; allowed: number };

const LANGUAGES: Array<[RegExp, Language]> = [
  [/\.[cm]?[jt]s$/, "script"],
  [/\.sol$/, "solidity"],
  [/\.rs$/, "rust"],
  [/\.toml$/, "toml"],
  [/\.ya?ml$/, "yaml"],
];

const ALLOWED: Record<Language, (comment: string, line: string) => boolean> = {
  script: () => false,
  solidity: (comment) => /^\/\/\s*SPDX-License-Identifier:/.test(comment),
  rust: () => false,
  toml: () => false,
  yaml: (comment, line) =>
    /^#\s*v\d[\w.-]*\s*$/.test(comment) && /uses:\s*\S+@[0-9a-f]{40}\s/.test(line),
};

const VENDORED = [".agents/", ".kiro/", "apps/website/public/kit/", "apps/website/src/stageshow/"];
const GENERATED = /(^|\/)routeTree\.gen\.ts$/;
const BASELINE = new URL("../comment-baseline.json", import.meta.url);
const REGEX_AFTER = new Set("(,=:[!&|?{};+-*%<>~^");
const REGEX_AFTER_WORD = new Set([
  "return",
  "typeof",
  "case",
  "do",
  "else",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "yield",
  "await",
]);

export function findComments(path: string, source: string): Array<Comment> | undefined {
  const language = LANGUAGES.find(([pattern]) => pattern.test(path))?.[1];
  if (!language) {
    return undefined;
  }
  const spans =
    language === "toml"
      ? tomlSpans(source)
      : language === "yaml"
        ? yamlSpans(source)
        : codeSpans(source, language);
  const kept = spans.filter(
    (span) =>
      !ALLOWED[language](source.slice(span.start, span.end), lineAround(source, span.start)),
  );
  return toLines(source, kept);
}

export function ratchet(
  counts: Readonly<Record<string, number>>,
  baseline: Readonly<Record<string, number>>,
) {
  const grown: Array<Entry> = [];
  const shrunk: Array<Entry> = [];
  const tightened: Record<string, number> = {};
  for (const path of [...new Set([...Object.keys(counts), ...Object.keys(baseline)])].sort()) {
    const now = counts[path] ?? 0;
    const allowed = baseline[path] ?? 0;
    if (now > allowed) {
      grown.push({ path, now, allowed });
    }
    if (now < allowed) {
      shrunk.push({ path, now, allowed });
    }
    if (Math.min(now, allowed) > 0) {
      tightened[path] = Math.min(now, allowed);
    }
  }
  return { grown, shrunk, tightened };
}

function codeSpans(s: string, language: "script" | "solidity" | "rust"): Array<Span> {
  const spans: Array<Span> = [];
  const templates: Array<number> = [];
  let depth = 0;
  let prev = "";
  let prevWord = "";
  let i = 0;
  const enterTemplate = (from: number): number => {
    const { end, opensExpression } = scanTemplate(s, from);
    if (opensExpression) {
      templates.push(depth);
    }
    return end;
  };
  while (i < s.length) {
    const c = s.charAt(i);
    const n = s[i + 1];
    const rawEnd = language === "rust" ? rawStringEnd(s, i) : undefined;
    if (c === "/" && n === "/") {
      const end = endOfLine(s, i);
      spans.push({ start: i, end });
      i = end;
    } else if (c === "/" && n === "*") {
      const end = blockCommentEnd(s, i, language === "rust");
      spans.push({ start: i, end });
      i = end;
    } else if (c === '"') {
      i = quotedEnd(s, i, '"');
      prev = c;
    } else if (c === "'") {
      i = language === "rust" ? rustQuoteEnd(s, i) : quotedEnd(s, i, "'");
      prev = c;
    } else if (rawEnd !== undefined) {
      i = rawEnd;
      prev = '"';
    } else if (language === "script" && c === "`") {
      i = enterTemplate(i + 1);
      prev = c;
    } else if (language === "script" && c === "}" && templates.at(-1) === depth) {
      templates.pop();
      i = enterTemplate(i + 1);
      prev = "`";
    } else if (language === "script" && c === "/" && regexAllowed(prev, prevWord)) {
      i = regexEnd(s, i);
      prev = "/";
      prevWord = "";
    } else if (isIdent(c)) {
      let j = i;
      while (j < s.length && isIdent(s[j])) {
        j++;
      }
      prevWord = s.slice(i, j);
      prev = s.charAt(j - 1);
      i = j;
    } else {
      if (c === "{") {
        depth++;
      }
      if (c === "}") {
        depth--;
      }
      if (!/\s/.test(c)) {
        prev = c;
        prevWord = "";
      }
      i++;
    }
  }
  return spans;
}

function scanTemplate(s: string, from: number): TemplateScan {
  let i = from;
  while (i < s.length) {
    if (s[i] === "\\") {
      i += 2;
    } else if (s[i] === "`") {
      return { end: i + 1, opensExpression: false };
    } else if (s[i] === "$" && s[i + 1] === "{") {
      return { end: i + 2, opensExpression: true };
    } else {
      i++;
    }
  }
  return { end: i, opensExpression: false };
}

function regexAllowed(prev: string, prevWord: string): boolean {
  if (prev === "") {
    return true;
  }
  if (isIdent(prev)) {
    return REGEX_AFTER_WORD.has(prevWord);
  }
  return REGEX_AFTER.has(prev);
}

function regexEnd(s: string, start: number): number {
  let i = start + 1;
  let inClass = false;
  while (i < s.length && s[i] !== "\n") {
    const c = s[i];
    if (c === "\\") {
      i += 2;
    } else {
      if (c === "[") {
        inClass = true;
      }
      if (c === "]") {
        inClass = false;
      }
      i++;
      if (c === "/" && !inClass) {
        break;
      }
    }
  }
  while (i < s.length && /[a-z]/.test(s.charAt(i))) {
    i++;
  }
  return i;
}

function blockCommentEnd(s: string, start: number, nests: boolean): number {
  let level = 1;
  let i = start + 2;
  while (i < s.length) {
    if (nests && s.startsWith("/*", i)) {
      level++;
      i += 2;
    } else if (s.startsWith("*/", i)) {
      i += 2;
      if (--level === 0) {
        return i;
      }
    } else {
      i++;
    }
  }
  return s.length;
}

function quotedEnd(s: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < s.length) {
    if (s[i] === "\\") {
      i += 2;
    } else if (s[i] === quote) {
      return i + 1;
    } else {
      i++;
    }
  }
  return s.length;
}

function rustQuoteEnd(s: string, start: number): number {
  if (s[start + 1] === "\\") {
    const close = s.indexOf("'", start + 3);
    return close === -1 ? s.length : close + 1;
  }
  const width = (s.codePointAt(start + 1) ?? 0) > 0xff_ff ? 2 : 1;
  return s[start + 1 + width] === "'" ? start + 2 + width : start + 1;
}

function rawStringEnd(s: string, start: number): number | undefined {
  if (isIdent(s[start - 1])) {
    return undefined;
  }
  let i = start;
  if (s[i] === "b") {
    i++;
  }
  if (s[i] !== "r") {
    return undefined;
  }
  i++;
  let hashes = 0;
  while (s[i] === "#") {
    hashes++;
    i++;
  }
  if (s[i] !== '"') {
    return undefined;
  }
  const close = `"${"#".repeat(hashes)}`;
  const end = s.indexOf(close, i + 1);
  return end === -1 ? s.length : end + close.length;
}

function tomlSpans(s: string): Array<Span> {
  const spans: Array<Span> = [];
  let i = 0;
  while (i < s.length) {
    if (s.startsWith('"""', i)) {
      i = multilineEnd(s, i, '"""', true);
    } else if (s.startsWith("'''", i)) {
      i = multilineEnd(s, i, "'''", false);
    } else if (s[i] === '"') {
      i = quotedEnd(s, i, '"');
    } else if (s[i] === "'") {
      i = multilineEnd(s, i, "'", false);
    } else if (s[i] === "#") {
      const end = endOfLine(s, i);
      spans.push({ start: i, end });
      i = end;
    } else {
      i++;
    }
  }
  return spans;
}

function multilineEnd(s: string, start: number, close: string, escapes: boolean): number {
  let i = start + close.length;
  while (i < s.length) {
    if (escapes && s[i] === "\\") {
      i += 2;
    } else if (s.startsWith(close, i)) {
      return i + close.length;
    } else {
      i++;
    }
  }
  return s.length;
}

function yamlSpans(s: string): Array<Span> {
  const spans: Array<Span> = [];
  let offset = 0;
  let blockIndent: number | undefined;
  for (const line of s.split("\n")) {
    const indent = line.search(/[^ ]|$/);
    const inBlock = blockIndent !== undefined && (line.trim() === "" || indent > blockIndent);
    if (!inBlock) {
      blockIndent = undefined;
      const comment = yamlCommentStart(line);
      if (comment !== undefined) {
        spans.push({ start: offset + comment, end: offset + line.length });
      }
      const content = comment === undefined ? line : line.slice(0, comment);
      if (/(^|[:-]\s+)[|>][-+0-9]*\s*$/.test(content)) {
        blockIndent = indent;
      }
    }
    offset += line.length + 1;
  }
  return spans;
}

function yamlCommentStart(line: string): number | undefined {
  let quote: string | undefined;
  let prev = "";
  for (let j = 0; j < line.length; j++) {
    const c = line.charAt(j);
    if (quote) {
      if (quote === "'" && c === "'" && line[j + 1] === "'") {
        j++;
      } else if (quote === '"' && c === "\\") {
        j++;
      } else if (c === quote) {
        quote = undefined;
      }
    } else if ((c === '"' || c === "'") && (prev === "" || ":-[{,".includes(prev))) {
      quote = c;
    } else if (c === "#" && (j === 0 || /\s/.test(line.charAt(j - 1)))) {
      return j;
    } else if (!/\s/.test(c)) {
      prev = c;
    }
  }
  return undefined;
}

function toLines(s: string, spans: ReadonlyArray<Span>): Array<Comment> {
  const starts = [0];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\n") {
      starts.push(i + 1);
    }
  }
  const segments = new Map<number, Array<Span>>();
  for (const span of spans) {
    for (
      let line = lineIndex(starts, span.start);
      line < starts.length && offsetOfLine(starts, line) < span.end;
      line++
    ) {
      const lineStart = offsetOfLine(starts, line);
      const lineEnd = line + 1 < starts.length ? offsetOfLine(starts, line + 1) - 1 : s.length;
      const piece = { start: Math.max(span.start, lineStart), end: Math.min(span.end, lineEnd) };
      if (piece.end > piece.start) {
        segments.set(line, [...(segments.get(line) ?? []), piece]);
      }
    }
  }
  return [...segments.entries()]
    .sort(([a], [b]) => a - b)
    .map(([line, pieces]) => {
      const lineStart = offsetOfLine(starts, line);
      const lineEnd = line + 1 < starts.length ? offsetOfLine(starts, line + 1) - 1 : s.length;
      let rest = "";
      let at = lineStart;
      for (const piece of pieces) {
        rest += s.slice(at, piece.start);
        at = piece.end;
      }
      rest += s.slice(at, lineEnd);
      return {
        line: line + 1,
        fullLine: rest.trim() === "",
        text: pieces.map((piece) => s.slice(piece.start, piece.end).trim()).join(" "),
      };
    });
}

function offsetOfLine(starts: ReadonlyArray<number>, line: number): number {
  const offset = starts[line];
  return offset ?? panic(`No line ${line} in a file of ${starts.length} lines`);
}

function lineIndex(starts: ReadonlyArray<number>, offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (offsetOfLine(starts, mid) <= offset) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low;
}

function lineAround(s: string, offset: number): string {
  return s.slice(s.lastIndexOf("\n", offset - 1) + 1, endOfLine(s, offset));
}

function endOfLine(s: string, from: number): number {
  const end = s.indexOf("\n", from);
  return end === -1 ? s.length : end;
}

function isIdent(c: string | undefined): boolean {
  return c !== undefined && /[A-Za-z0-9_$]/.test(c);
}

function scanRepo(): Map<string, Array<Comment>> {
  const root = new URL("..", import.meta.url);
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root },
  )
    .toString()
    .split("\0")
    .filter(
      (path) =>
        path &&
        !VENDORED.some((prefix) => path.startsWith(prefix)) &&
        !GENERATED.test(path) &&
        existsSync(new URL(path, root)),
    );
  const found = new Map<string, Array<Comment>>();
  for (const path of [...new Set(files)].sort()) {
    const comments = findComments(path, readFileSync(new URL(path, root), "utf8"));
    if (comments?.length) {
      found.set(path, comments);
    }
  }
  return found;
}

class BaselineError extends TaggedError("BaselineError")<{ message: string; cause?: unknown }> {}

const isBaseline = (value: unknown): value is Readonly<Record<string, number>> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(
    (count) => typeof count === "number" && Number.isInteger(count) && count >= 0,
  );

const toBaseline = (json: string): Readonly<Record<string, number>> | undefined => {
  const parsed: unknown = JSON.parse(json);
  return isBaseline(parsed) ? parsed : undefined;
};

const parseBaseline = (json: string): Result<Readonly<Record<string, number>>, BaselineError> =>
  Result.try({
    try: () => toBaseline(json),
    catch: (cause) =>
      new BaselineError({ message: "comment-baseline.json is not valid JSON", cause }),
  }).andThen((baseline) =>
    baseline === undefined
      ? Result.err(
          new BaselineError({
            message:
              "comment-baseline.json must map each file path to a whole number of comment lines",
          }),
        )
      : Result.ok(baseline),
  );

function main(args: ReadonlyArray<string>): number {
  const found = scanRepo();
  const counts = Object.fromEntries([...found].map(([path, comments]) => [path, comments.length]));
  const parsed = existsSync(BASELINE)
    ? parseBaseline(readFileSync(BASELINE, "utf8"))
    : Result.ok<Readonly<Record<string, number>>>({});
  if (parsed.isErr()) {
    console.error(parsed.error.message);
    return 1;
  }
  const baseline = parsed.value;
  const { grown, shrunk, tightened } = ratchet(counts, baseline);

  if (args[0] === "--list") {
    const prefixes = args.slice(1);
    for (const [path, comments] of found) {
      if (prefixes.length && !prefixes.some((prefix) => path.startsWith(prefix))) {
        continue;
      }
      for (const c of comments) {
        console.log(`${path}:${c.line}: ${c.text}`);
      }
    }
    return 0;
  }
  if (args[0] === "--report") {
    const all = [...found.values()].flat();
    for (const [path, comments] of found) {
      console.log(`${String(comments.length).padStart(5)}  ${path}`);
    }
    console.log(
      `${all.length} comment lines in ${found.size} files; deleting them all removes ${all.filter((c) => c.fullLine).length} lines`,
    );
    return 0;
  }
  if (args[0] === "--seed") {
    if (existsSync(BASELINE)) {
      console.error("comment-baseline.json exists already. A ratchet only tightens: use --update");
      return 1;
    }
    writeFileSync(BASELINE, `${JSON.stringify(counts, null, 2)}\n`);
    return 0;
  }
  if (args[0] === "--update") {
    writeFileSync(BASELINE, `${JSON.stringify(tightened, null, 2)}\n`);
    for (const e of grown) {
      console.log(`still over: ${e.path} has ${e.now} comment lines, ${e.allowed} allowed`);
    }
    console.log(
      `comment-baseline.json now allows ${Object.values(tightened).reduce((a, b) => a + b, 0)} comment lines`,
    );
    return grown.length ? 1 : 0;
  }

  for (const e of grown) {
    console.error(`${e.path}: ${e.now} comment lines, ${e.allowed} allowed`);
    for (const c of found.get(e.path) ?? []) {
      console.error(`  ${e.path}:${c.line}: ${c.text}`);
    }
  }
  if (grown.length) {
    console.error(
      "\nRay's code has no comments. Say it with names and tests, and record a decision in docs/adr. Run /delete-comment to sort old comments.",
    );
  }
  for (const e of shrunk) {
    console.error(`${e.path}: ${e.now} comment lines, baseline still allows ${e.allowed}`);
  }
  if (shrunk.length) {
    console.error("\nComments were deleted. Lock that in: vp run lint:comments --update");
  }
  return grown.length || shrunk.length ? 1 : 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
