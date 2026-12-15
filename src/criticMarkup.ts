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
    const text = parts[0] ?? "";
    const decoded = kind === "comment" && attributes.encoding === "entities"
      ? text.replace(/&(?:amp|#10);/g, (entity) => entity === "&amp;" ? "&" : "\n")
      : text;
    pattern.lastIndex = end + terminator.length + 1;
    marks.push({
      start: match.index, end: pattern.lastIndex, kind, text: decoded,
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

export type Suggestion = Mark & { kind: "add" | "delete" | "replace" };

export type ReviewEntry = CommentThread & {
  offset: number;
  suggestion?: Suggestion;
  local?: LocalDiscussion;
};

export type SourceAnchor = {
  kind: "mark" | "text" | "rendered" | "image";
  text: string;
  before: string;
  after: string;
};

export type ReviewComment = Pick<Mark, "author" | "date" | "text">;

export type ReviewDiff = { before: string; after: string };

export function reviewDiffForMark(mark: Mark | undefined): ReviewDiff | undefined {
  switch (mark?.kind) {
    case "add":
      return { before: "", after: mark.text };
    case "delete":
      return { before: mark.text, after: "" };
    case "replace":
      return { before: mark.text, after: mark.replacement ?? "" };
    default:
      return undefined;
  }
}

export type LocalDiscussion = {
  id: string;
  quote: string;
  target?: SourceAnchor;
  comments: ReadonlyArray<ReviewComment & { id: string }>;
  resolved: boolean;
  fileMarkup?: string;
  proposal?: ReviewDiff & { outcome: "accepted" | "rejected" };
  hidden?: boolean;
};

export function isResolvedDiscussion(entry: ReviewEntry | undefined): boolean {
  // Older versions could resolve the discussion on a proposal before its wording was decided.
  return !entry?.suggestion && entry?.local?.resolved === true;
}

function isSuggestion(mark: Mark): mark is Suggestion {
  return mark.kind === "add" || mark.kind === "delete" || mark.kind === "replace";
}

export function reviewEntries(source: string, marks: Mark[]): ReviewEntry[] {
  const entries = new Map<number, ReviewEntry>();
  for (const mark of marks) {
    if (isSuggestion(mark)) {
      entries.set(mark.start, { offset: mark.start, anchor: mark, suggestion: mark, comments: [] });
    }
  }
  for (const thread of commentThreads(source, marks)) {
    const offset = thread.anchor?.start ?? thread.comments[0]!.start;
    entries.set(offset, { ...entries.get(offset), ...thread, offset });
  }
  return [...entries.values()].sort((a, b) => a.offset - b.offset);
}

export function appendReviewComment(source: string, entry: ReviewEntry, markup: string): string {
  const end = entry.comments.at(-1)?.end ?? entry.suggestion?.end;
  return end === undefined ? source : source.slice(0, end) + markup + source.slice(end);
}

export function resolveCommentThread(source: string, entry: ReviewEntry): string | undefined {
  const end = entry.comments.at(-1)?.end;
  if (entry.suggestion || end === undefined) return undefined;
  const text = entry.anchor?.kind === "highlight" ? entry.anchor.text : "";
  return source.slice(0, entry.offset) + text + source.slice(end);
}

export function sourceAnchor(
  source: string,
  offset: number,
  end: number,
  kind: SourceAnchor["kind"],
): SourceAnchor {
  return {
    kind,
    text: source.slice(offset, end),
    before: source.slice(Math.max(0, offset - 32), offset),
    after: source.slice(end, end + 32),
  };
}

function locateAnchor(source: string, anchor: SourceAnchor): number | undefined {
  if (!anchor.text) return undefined;
  const first = source.indexOf(anchor.text);
  if (first < 0) return undefined;
  if (source.indexOf(anchor.text, first + 1) < 0) return first;

  const context = anchor.before + anchor.text + anchor.after;
  const match = source.indexOf(context);
  if (match >= 0 && source.indexOf(context, match + 1) < 0) return match + anchor.before.length;
  return undefined;
}

export function restoreCommentThread(
  source: string,
  marks: Mark[],
  thread: LocalDiscussion,
  markup: string,
): { source: string; offset: number } | undefined {
  const [entry, ...other] = reviewEntries(markup, parseMarks(markup));
  if (!entry || other.length || entry.offset !== 0 || entry.anchor?.kind !== "highlight" ||
      entry.anchor.text !== thread.quote || entry.comments.at(-1)?.end !== markup.length) return undefined;
  const offset = uniquePassage(source, thread.quote, marks);
  if (offset === undefined || (thread.target?.kind === "text" && locateAnchor(source, thread.target) !== offset)) return undefined;
  return {
    source: source.slice(0, offset) + markup + source.slice(offset + thread.quote.length),
    offset,
  };
}

export function withLocalDiscussions(
  source: string,
  marks: Mark[],
  entries: ReviewEntry[],
  local: readonly LocalDiscussion[],
) {
  const discussions = new Map(entries.map((entry) => [entry.offset, entry]));
  const previewMarks = [...marks];
  for (const [index, thread] of local.entries()) {
    const target = thread.target;
    const offset = !(thread.resolved && thread.proposal) && (target?.kind === "mark" || target?.kind === "text")
      ? locateAnchor(source, target)
      : undefined;
    if (offset !== undefined && target) {
      const current = discussions.get(offset);
      if (
        target.kind === "mark" &&
        current &&
        (current.anchor ?? current.comments[0])?.end === offset + target.text.length
      ) {
        discussions.set(offset, { ...current, local: thread });
        continue;
      }
      if (target.kind === "text" && uniquePassage(source, target.text, previewMarks) === offset) {
        const anchor: Mark = {
          start: offset,
          end: offset + target.text.length,
          kind: "highlight",
          text: target.text,
        };
        previewMarks.push(anchor);
        discussions.set(offset, { offset, anchor, comments: [], local: thread });
        continue;
      }
    }
    // Keep a detached discussion readable when its passage changes or cannot be mapped to source.
    discussions.set(-index - 1, { offset: -index - 1, comments: [], local: thread });
  }
  return {
    marks: previewMarks.sort((a, b) => a.start - b.start),
    entries: [...discussions.values()].sort(
      (a, b) =>
        (a.offset < 0 ? source.length - a.offset : a.offset) -
        (b.offset < 0 ? source.length - b.offset : b.offset),
    ),
  };
}

export function discussionComments(entry: ReviewEntry): Array<ReviewComment & { id: string }> {
  const comments = entry.comments.map(({ start, author, date, text }) => ({
    id: `source-${start}`,
    text,
    ...(author ? { author } : {}),
    ...(date ? { date } : {}),
  }));
  for (const reply of entry.local?.comments ?? []) {
    const replyDate = reply.date;
    const later = replyDate ? comments.findIndex(({ date }) => date && date > replyDate) : -1;
    comments.splice(later < 0 ? comments.length : later, 0, reply);
  }
  return comments;
}

function escapeReviewText(text: string): string {
  // Entities keep payloads literal and preserve surrounding Markdown flanking and whitespace.
  return text.replace(/[&<>`*_~\\[\]$]/g, (character) => `&#${character.charCodeAt(0)};`);
}

function inlineMark(kind: string, text: string, target: number | undefined): string {
  const control = target === undefined ? "" : ` data-t3-review-target="${target}" role="button" tabindex="0"`;
  return `<span data-t3-review-mark="${kind}"${control}>${escapeReviewText(text)}</span>`;
}

export function previewMarkdown(source: string, marks: Mark[], entries: ReviewEntry[]) {
  const openEntries = entries.filter((entry) => !isResolvedDiscussion(entry));
  const hiddenAnchors = new Set(entries.filter(isResolvedDiscussion).map((entry) => entry.anchor?.start));
  const markers = new Map(openEntries.flatMap((entry, index) => {
    const comment = entry.comments[0];
    return comment ? [[comment.start, { label: index + 1, target: entry.offset }] as const] : [];
  }));
  const targets = new Map(openEntries.flatMap((entry) =>
    entry.anchor ? [[entry.anchor.start, entry.offset] as const] : [],
  ));
  let offset = 0;
  let markdown = "";
  const replacements: Array<{ start: number; end: number; sourceEnd: number }> = [];
  for (const mark of marks) {
    markdown += source.slice(offset, mark.start);
    const start = markdown.length;
    const marker = markers.get(mark.start);
    const target = targets.get(mark.start);
    switch (mark.kind) {
      case "add": markdown += inlineMark("addition", mark.text, target); break;
      case "delete": markdown += inlineMark("deletion", mark.text, target); break;
      case "replace":
        markdown += inlineMark("deletion", mark.text, target) + " " + inlineMark("addition", mark.replacement ?? "", target);
        break;
      case "highlight":
        markdown += hiddenAnchors.has(mark.start) ? escapeReviewText(mark.text) : inlineMark("highlight", mark.text, target);
        break;
      case "authored": markdown += escapeReviewText(mark.text); break;
      case "comment": if (marker) markdown += inlineMark("comment", `Comment ${marker.label}`, marker.target); break;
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

export function commentMarkup(
  text: string,
  author: string,
  date = new Date().toISOString().replace(/\.\d+Z$/, "Z"),
): string | undefined {
  const payload = text.trim();
  if (
    !payload ||
    /<<\}|\{/.test(payload) ||
    /["{}\r\n]/.test(author) ||
    /["{}\r\n]/.test(date)
  )
    return undefined;
  const name = author ? `author="${author}" ` : "";
  const multiline = /[\r\n]/.test(payload);
  const body = multiline ? payload.replaceAll("&", "&amp;").replace(/\r\n|\r|\n/g, "&#10;") : payload;
  const encoding = multiline ? ' encoding="entities"' : "";
  return `{${name}date="${date}"${encoding}>>${body}<<}`;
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
