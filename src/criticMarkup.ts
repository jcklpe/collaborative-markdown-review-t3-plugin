export type Mark = {
  start: number;
  end: number;
  kind: "comment" | "add" | "delete" | "replace" | "highlight" | "authored";
  text: string;
  replacement?: string;
  author?: string;
  date?: string;
};

const delimiters = {
  ">>": ["comment", "<<"],
  "++": ["add", "++"],
  "--": ["delete", "--"],
  "~~": ["replace", "~~"],
  "==": ["highlight", "=="],
  "=+": ["authored", "+="],
} as const;

function frontmatterEnd(source: string): number {
  return /^(?:\uFEFF)?---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(source)?.[0].length ?? 0;
}

export function parseMarks(source: string): Mark[] {
  const marks: Mark[] = [];
  // Keep fenced and inline code literal. An unclosed fence consumes the rest of its file.
  const pattern = /^ {0,3}(`{3,}|~{3,})[^\r\n]*(?:\r?\n|$)|(`+)[^\r\n]*?\2|\\[{}]|\{((?:[a-z]+="[^"{}\r\n]*"(?: +(?=[a-z]+=")|(?=[+\-=~>])))*)(>>|\+\+|--|~~|==|=\+)/gm;
  pattern.lastIndex = frontmatterEnd(source);
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    if (match[1]) {
      const fence = match[1];
      const close = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}[ \t]*\\r?$`, "gm");
      close.lastIndex = pattern.lastIndex;
      const closing = close.exec(source);
      pattern.lastIndex = closing ? close.lastIndex : source.length;
      continue;
    }
    const sigil = match[4] as keyof typeof delimiters | undefined;
    if (!sigil) continue;
    const [kind, terminator] = delimiters[sigil];
    const end = source.indexOf(terminator + "}", pattern.lastIndex);
    if (end < 0) continue;
    const body = source.slice(pattern.lastIndex, end);
    if (!body || /[\r\n]/.test(body) || /\{(?:[a-z]+="|>>|\+\+|--|~~|==|=\+)/.test(body)) continue;
    const parts = kind === "replace" ? body.split("~>") : [body];
    if (kind === "replace" && parts.length !== 2) continue;
    const attributes = Object.fromEntries(
      Array.from((match[3] ?? "").matchAll(/([a-z]+)="([^"]*)"/g), ([, key, value]) => [key, value]),
    );
    pattern.lastIndex = end + terminator.length + 1;
    marks.push({
      start: match.index, end: pattern.lastIndex, kind, text: parts[0] ?? "",
      ...(parts.length === 2 ? { replacement: parts[1] } : {}),
      ...(attributes.author ? { author: attributes.author } : {}),
      ...(attributes.date ? { date: attributes.date } : {}),
    });
  }
  return marks;
}

export type CommentThread = { anchor?: Mark; comments: Mark[] };

export function commentThreads(source: string, marks: Mark[]): CommentThread[] {
  const threads: CommentThread[] = [];
  for (const [index, mark] of marks.entries()) {
    if (mark.kind !== "comment") continue;
    const previous = marks[index - 1];
    const adjacent = previous && /^[ \t]*$/.test(source.slice(previous.end, mark.start));
    if (adjacent && previous.kind === "comment") {
      threads.at(-1)?.comments.push(mark);
    } else {
      const anchor = adjacent && previous.kind !== "authored" ? previous : undefined;
      threads.push({ ...(anchor ? { anchor } : {}), comments: [mark] });
    }
  }
  return threads;
}

function inlineMark(kind: string, text: string): string {
  // Entities keep payloads literal and preserve surrounding Markdown flanking and whitespace.
  const escaped = text.replace(/[&<>`*_~\\[\]$]/g, (character) => `&#${character.charCodeAt(0)};`);
  return `<span data-t3-review-mark="${kind}">${escaped}</span>`;
}

export function previewMarkdown(source: string, marks: Mark[], threads: CommentThread[]) {
  const numbers = new Map(threads.map((thread, index) => [thread.comments[0]?.start, index + 1]));
  let offset = 0;
  let markdown = "";
  const replacements: Array<{ start: number; end: number; sourceEnd: number }> = [];
  for (const mark of marks) {
    markdown += source.slice(offset, mark.start);
    const start = markdown.length;
    const number = numbers.get(mark.start);
    switch (mark.kind) {
      case "add": markdown += inlineMark("addition", mark.text); break;
      case "delete": markdown += inlineMark("deletion", mark.text); break;
      case "replace":
        markdown += inlineMark("deletion", mark.text) + " " + inlineMark("addition", mark.replacement ?? "");
        break;
      case "highlight": markdown += inlineMark("highlight", mark.text); break;
      case "authored": markdown += inlineMark("authored", mark.text); break;
      case "comment": if (number) markdown += inlineMark("comment", `Comment ${number}`); break;
    }
    replacements.push({ start, end: markdown.length, sourceEnd: mark.end });
    offset = mark.end;
  }
  markdown += source.slice(offset);

  return {
    markdown,
    sourceOffset(renderedOffset: number): number | undefined {
      let delta = 0;
      for (const { start, end, sourceEnd } of replacements) {
        if (renderedOffset < start) break;
        if (renderedOffset < end) return undefined;
        delta = sourceEnd - end;
      }
      return renderedOffset + delta;
    },
  };
}

export function lineAt(source: string, offset: number): number {
  return source.slice(0, offset).split(/\r\n|\r|\n/).length;
}

export function uniquePassage(source: string, quote: string, marks: Mark[]): number | undefined {
  if (!quote || /[\r\n{}]/.test(quote)) return undefined;
  const start = source.indexOf(quote);
  if (start < frontmatterEnd(source) || source.indexOf(quote, start + 1) >= 0) return undefined;
  if (marks.some((mark) => mark.start < start + quote.length && start < mark.end)) return undefined;
  // Do not insert a review mark into source syntax that the preview stripped or rearranged.
  const line = source.split(/\r\n|\r|\n/)[lineAt(source, start) - 1] ?? "";
  if (/[\x60<>*_[\]~\\|]/.test(line) || /^( {4}|\t|\s*#{1,6}\s)/.test(line)) return undefined;
  const wrapped = source.slice(0, start) + "{==" + quote + "==}{>>probe<<}" + source.slice(start + quote.length);
  return parseMarks(wrapped).some((mark) => mark.start === start && mark.kind === "highlight")
    ? start : undefined;
}

export function commentMarkup(text: string, author: string): string | undefined {
  const payload = text.trim();
  if (!payload || /[\r\n]|<<\}|\{/.test(payload) || /["{}\r\n]/.test(author)) return undefined;
  const date = new Date().toISOString().slice(0, 10);
  return `{author="${author}" date="${date}">>${payload}<<}`;
}

export function resolveSuggestion(source: string, mark: Mark, accept: boolean): string | undefined {
  if (mark.kind !== "add" && mark.kind !== "delete" && mark.kind !== "replace") return undefined;
  const marks = parseMarks(source);
  const current = marks.find((candidate) => candidate.start === mark.start && candidate.end === mark.end);
  if (!current || current.kind !== mark.kind || current.text !== mark.text || current.replacement !== mark.replacement) return undefined;
  const replacement = mark.kind === "add" ? (accept ? mark.text : "")
    : mark.kind === "delete" ? (accept ? "" : mark.text)
    : (accept ? mark.replacement ?? "" : mark.text);
  const thread = commentThreads(source, marks).find(({ anchor }) => anchor?.start === mark.start);
  const end = thread?.comments.at(-1)?.end ?? mark.end;
  return source.slice(0, mark.start) + replacement + source.slice(end);
}
