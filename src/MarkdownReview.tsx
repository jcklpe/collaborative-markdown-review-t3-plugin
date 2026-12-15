import * as Schema from "effect/Schema";
import { CheckIcon, PanelRightIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { readLocalStorageValue, useLocalStorage } from "~/hooks/useLocalStorage";
import { Button } from "../ui/button";
import {
  appendReviewComment,
  commentMarkup,
  discussionComments,
  lineAt,
  parseMarks,
  previewMarkdown,
  resolveSuggestion,
  reviewEntries,
  sourceAnchor,
  uniquePassage,
  withLocalDiscussions,
  type LocalDiscussion,
  type ReviewEntry,
} from "./criticMarkup";
import { FileExplorerPane } from "./FileExplorerPane";
import { MarkdownReviewSelection, reviewTarget } from "./MarkdownReviewSelection";
import "./markdownReview.css";

type Citation = { quote: string; text: string; startLine: number; endLine: number };
const historySchema = Schema.Array(
  Schema.Struct({
    id: Schema.String,
    quote: Schema.String,
    target: Schema.optionalKey(
      Schema.Struct({
        kind: Schema.Literals(["mark", "text"]),
        text: Schema.String,
        before: Schema.String,
        after: Schema.String,
      }),
    ),
    comments: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        text: Schema.String,
        author: Schema.optionalKey(Schema.String),
        date: Schema.optionalKey(Schema.String),
      }),
    ),
    resolved: Schema.Boolean,
  }),
);
const emptyHistory: readonly LocalDiscussion[] = [];

function isResolvedDiscussion(entry: ReviewEntry | undefined): boolean {
  // A legacy Resolve action may have marked a proposal as closed without deciding the edit.
  return !entry?.suggestion && entry?.local?.resolved === true;
}

export function MarkdownReview({
  source,
  documentId,
  readOnly,
  onSave,
  onCite,
  render,
}: {
  source: string;
  documentId: string;
  readOnly: boolean;
  onSave: (expected: string, next: string) => boolean;
  onCite: (citation: Citation) => void;
  render: (preview: ReturnType<typeof previewMarkdown>) => ReactNode;
}) {
  const [showReviewPane, setShowReviewPane] = useState(false);
  const paneId = useId();
  const [selectedReview, setSelectedReview] = useState<{ offset: number }>();
  const pane = useRef<HTMLDivElement>(null);
  const paneHeader = useRef<HTMLLabelElement>(null);
  const [author, setAuthor] = useLocalStorage("markdownEditingT3Plugin.author", "", Schema.String);
  const [status, setStatus] = useState("");
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const historyKey = `markdownEditingT3Plugin.history.v1:${documentId}`;
  const [history, setHistory] = useLocalStorage(historyKey, emptyHistory, historySchema);
  const marks = useMemo(() => parseMarks(source), [source]);
  const fileEntries = useMemo(() => reviewEntries(source, marks), [source, marks]);
  const review = useMemo(
    () => withLocalDiscussions(source, marks, fileEntries, history),
    [source, marks, fileEntries, history],
  );
  const preview = useMemo(
    () => previewMarkdown(source, review.marks, review.entries),
    [source, review],
  );

  useEffect(() => {
    if (!showReviewPane || !selectedReview) return;
    const rail = pane.current;
    const card = rail?.querySelector<HTMLElement>(`[data-review-card="${selectedReview.offset}"]`);
    if (!rail || !card) return;
    const distance = card.getBoundingClientRect().top - rail.getBoundingClientRect().top;
    rail.scrollTop += distance - (paneHeader.current?.offsetHeight ?? 0) - 12;
    card.focus({ preventScroll: true });
  }, [selectedReview, showReviewPane]);

  function focusReview(offset: number) {
    setShowReviewPane(true);
    setSelectedReview({ offset });
  }

  function openReview(target: EventTarget | null) {
    const offset = reviewTarget(target as Node | null);
    if (offset === undefined || !review.entries.some((entry) => entry.offset === offset))
      return false;
    focusReview(offset);
    return true;
  }

  function cite(quote: string, text: string, offset: number | undefined, end: number | undefined) {
    const startLine = offset === undefined ? 0 : lineAt(source, offset);
    const endLine = end === undefined ? startLine : lineAt(source, end);
    onCite({ quote, text, startLine, endLine });
  }

  function localDiscussion(
    entry: ReviewEntry | undefined,
    quote: string,
    start: number | undefined,
  ): LocalDiscussion {
    if (entry?.local) return entry.local;
    const mark = entry?.anchor ?? entry?.comments[0];
    const target = mark
      ? sourceAnchor(source, mark.start, mark.end, "mark")
      : start === undefined
        ? undefined
        : sourceAnchor(source, start, start + quote.length, "text");
    return {
      id: crypto.randomUUID(),
      ...(target ? { target } : {}),
      quote,
      comments: [],
      resolved: false,
    };
  }

  function updateHistory(
    thread: LocalDiscussion,
    update: (current: LocalDiscussion) => LocalDiscussion,
  ) {
    setHistory((current) => {
      const index = current.findIndex((item) => item.id === thread.id);
      return index < 0
        ? [...current, update(thread)]
        : current.map((item, i) => (i === index ? update(item) : item));
    });
    return readLocalStorageValue(historyKey, emptyHistory, historySchema);
  }

  function postComment({
    entry,
    quote,
    text,
    source: expected,
  }: {
    entry?: ReviewEntry | undefined;
    quote: string;
    text: string;
    source: string;
  }): string | undefined {
    if (source !== expected) return "The file changed. Review the passage and try again.";
    if (isResolvedDiscussion(entry)) return "Reopen this discussion before replying.";
    const authorName = author.trim();
    const date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const start = entry
      ? entry.offset >= 0
        ? entry.offset
        : undefined
      : uniquePassage(source, quote, review.marks);
    const end =
      entry?.anchor?.end ??
      entry?.comments[0]?.end ??
      (start === undefined ? undefined : start + quote.length);
    const markup = commentMarkup(text, authorName, date);
    const sourceEntry = entry && fileEntries.find((item) => item.offset === entry.offset);
    const next =
      readOnly || !markup || start === undefined
        ? undefined
        : sourceEntry
          ? appendReviewComment(source, sourceEntry, markup)
          : entry
            ? undefined
            : source.slice(0, start) +
              "{==" +
              quote +
              "==}" +
              markup +
              source.slice(start + quote.length);

    let focusOffset = start;
    if (next !== undefined) {
      if (next === source || !onSave(source, next))
        return "The file changed. Review the passage and try again.";
      setStatus("File save queued and citation added.");
    } else {
      const thread = localDiscussion(entry, quote, start);
      const reply = {
        id: crypto.randomUUID(),
        text,
        date,
        ...(authorName ? { author: authorName } : {}),
      };
      const saved = updateHistory(thread, (current) => ({
        ...current,
        comments: [...current.comments, reply],
      }));
      const index = saved.findIndex(
        (item) => item.id === thread.id && item.comments.some((comment) => comment.id === reply.id),
      );
      if (index < 0)
        return "T3 couldn’t save the comment to review history. Your draft is still here.";
      focusOffset ??= -index - 1;
      setStatus("Saved to T3 review history and added to the chat draft.");
    }

    const context = entry
      ? discussionComments(entry).map((item) => `${item.author ?? "You"}: ${item.text}`)
      : [];
    if (entry?.suggestion?.replacement !== undefined)
      context.unshift(`Proposed replacement: ${entry.suggestion.replacement}`);
    context.push(`${authorName || "Your comment"}: ${text}`);
    cite(quote, context.join("\n"), start, end === undefined ? undefined : end - 1);
    if (focusOffset !== undefined) focusReview(focusOffset);
    return undefined;
  }

  function decide(entry: ReviewEntry, accept: boolean) {
    if (readOnly || !entry.suggestion) return;
    const next = resolveSuggestion(source, entry.suggestion, accept);
    if (next === undefined || !onSave(source, next)) {
      setStatus("The file changed. Review the updated suggestion first.");
      return;
    }
    setSelectedReview(undefined);
    setStatus(
      accept ? "Suggestion accepted. File save queued." : "Suggestion rejected. File save queued.",
    );
  }

  function resolveDiscussion(entry: ReviewEntry, quote: string, resolved: boolean) {
    if (entry.suggestion) return;
    const thread = localDiscussion(entry, quote, undefined);
    const saved = updateHistory(thread, (current) => ({ ...current, resolved }));
    if (!saved.some((item) => item.id === thread.id && item.resolved === resolved)) {
      setStatus("T3 couldn’t save the discussion status.");
      return;
    }
    setStatus(resolved ? "Discussion resolved." : "Discussion reopened.");
    focusReview(entry.offset);
  }

  return (
    <section
      className="t3-markdown-review flex min-h-0 flex-1 flex-col"
      aria-label="Markdown review"
    >
      <div className="flex shrink-0 items-center justify-end gap-2 border-b border-border/60 px-3 py-1">
        {status && (
          <span className="mr-auto text-xs" role="status">
            {status}
          </span>
        )}
        <Button
          variant="ghost"
          size="xs"
          aria-expanded={showReviewPane}
          aria-controls={showReviewPane ? paneId : undefined}
          onClick={() => setShowReviewPane(!showReviewPane)}
        >
          <PanelRightIcon aria-hidden="true" />
          Review
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          ref={setSurface}
          onClick={(event) => {
            if (
              event.currentTarget.ownerDocument.getSelection()?.isCollapsed &&
              openReview(event.target)
            ) {
              event.preventDefault();
            }
          }}
          onKeyDown={(event) => {
            if ((event.key === "Enter" || event.key === " ") && openReview(event.target)) {
              event.preventDefault();
            }
          }}
        >
          {render(preview)}
        </div>
        <MarkdownReviewSelection
          surface={surface}
          source={source}
          onPost={(selection) =>
            postComment({
              ...selection,
              entry: review.entries.find((entry) => entry.offset === selection.target),
            })
          }
        />
        {showReviewPane && (
          <FileExplorerPane
            resizable
            storageKey="markdownEditingT3Plugin.reviewPaneWidth"
            defaultWidth={300}
            defaultWidthFraction={0.42}
            label="Document review"
            resizeLabel="Resize document review"
          >
            <div id={paneId} ref={pane} className="min-h-0 min-w-0 flex-1 overflow-auto">
              {review.entries.length > 0 && (
                <label
                  ref={paneHeader}
                  className="sticky top-0 z-10 flex items-center gap-2 border-b border-border/60 bg-background px-3 py-2 text-xs"
                >
                  Your name
                  <input
                    className="min-w-0 flex-1 rounded-sm border border-input px-2 py-1"
                    autoComplete="name"
                    placeholder="Optional"
                    value={author}
                    onChange={(event) => setAuthor(event.target.value)}
                  />
                </label>
              )}
              <div className="space-y-3 p-3">
                {review.entries.length === 0 && (
                  <p className="text-sm text-muted-foreground">No comments or suggested edits.</p>
                )}
                {review.entries.map((entry, index) => (
                  <ReviewCard
                    key={entry.offset < 0 ? entry.local?.id : entry.offset}
                    entry={entry}
                    number={index + 1}
                    source={source}
                    readOnly={readOnly}
                    selected={selectedReview?.offset === entry.offset}
                    onPost={(quote, text, source) => postComment({ entry, quote, text, source })}
                    onDecision={(accept) => decide(entry, accept)}
                    onResolve={(quote, resolved) => resolveDiscussion(entry, quote, resolved)}
                  />
                ))}
              </div>
            </div>
          </FileExplorerPane>
        )}
      </div>
    </section>
  );
}

function ReviewCard({
  entry,
  number,
  source,
  readOnly,
  selected,
  onPost,
  onDecision,
  onResolve,
}: {
  entry: ReviewEntry;
  number: number;
  source: string;
  readOnly: boolean;
  selected: boolean;
  onPost: (quote: string, text: string, expected: string) => string | undefined;
  onDecision: (accept: boolean) => void;
  onResolve: (quote: string, resolved: boolean) => void;
}) {
  const [draft, setDraft] = useState<{ text: string; source: string }>();
  const [error, setError] = useState<string>();
  const readOnlyNoteId = useId();
  const { anchor, suggestion, offset, local } = entry;
  const resolved = isResolvedDiscussion(entry);
  const line = offset < 0 ? undefined : lineAt(source, offset);
  const quote =
    anchor?.text ??
    local?.quote ??
    (line === undefined ? "" : (source.split(/\r\n|\r|\n/)[line - 1]?.trim() ?? ""));
  const title = suggestion ? "Suggested edit" : `Comment ${number}`;
  const label = line === undefined ? title : `${title} · Line ${line}`;
  const messages = discussionComments(entry);
  const rationale =
    suggestion?.author && entry.comments[0]?.author === suggestion.author
      ? messages.find((comment) => comment.id === `source-${entry.comments[0]?.start}`)
      : undefined;
  const replies = messages.filter((message) => message !== rationale);

  return (
    <article
      aria-label={label}
      className="space-y-3 rounded-lg border border-border bg-background p-3 text-sm outline-none data-[selected=true]:border-ring data-[selected=true]:ring-2 data-[selected=true]:ring-ring/45"
      data-review-card={offset}
      data-selected={selected}
      tabIndex={-1}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-xs font-medium">{label}</h3>
        {suggestion ? (
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="xs"
              variant="outline"
              disabled={readOnly}
              aria-describedby={readOnly ? readOnlyNoteId : undefined}
              onClick={() => onDecision(true)}
            >
              Accept
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={readOnly}
              aria-describedby={readOnly ? readOnlyNoteId : undefined}
              onClick={() => onDecision(false)}
            >
              Reject
            </Button>
          </div>
        ) : (
          <Button size="xs" variant="ghost-muted" onClick={() => onResolve(quote, !resolved)}>
            {resolved ? (
              "Reopen"
            ) : (
              <>
                <CheckIcon aria-hidden="true" /> Resolve discussion
              </>
            )}
          </Button>
        )}
      </div>
      {suggestion && readOnly && (
        <p id={readOnlyNoteId} className="text-xs text-muted-foreground">
          Read-only preview. Open the file from a writable workspace to decide this edit.
        </p>
      )}
      {resolved ? (
        <p className="text-xs text-muted-foreground" role="status">
          Discussion resolved
        </p>
      ) : (
        <>
          {line === undefined && local?.target && (
            <p className="text-xs text-muted-foreground">Passage changed or moved.</p>
          )}
          {!suggestion && (anchor || local) && (
            <blockquote className="wrap-break-word border-l-2 border-border pl-2 text-muted-foreground">
              {quote}
            </blockquote>
          )}
          <ol className="space-y-2.5">
            {suggestion && (
              <ReviewMessage author={suggestion.author} date={suggestion.date}>
                <p className="wrap-break-word">
                  {suggestion.kind !== "add" && (
                    <del data-t3-review-mark="deletion">{suggestion.text}</del>
                  )}
                  {suggestion.kind === "replace" && " "}
                  {suggestion.kind !== "delete" && (
                    <ins data-t3-review-mark="addition">
                      {suggestion.replacement ?? suggestion.text}
                    </ins>
                  )}
                </p>
                {rationale && (
                  <div>
                    {rationale.date && rationale.date !== suggestion.date && (
                      <ReviewTimestamp value={rationale.date} />
                    )}
                    <p className="wrap-break-word whitespace-pre-wrap">{rationale.text}</p>
                  </div>
                )}
              </ReviewMessage>
            )}
            {replies.map((comment, index) => {
              const previous = index > 0 ? replies[index - 1] : suggestion;
              return (
                <ReviewMessage
                  key={comment.id}
                  author={comment.author}
                  date={comment.date}
                  continuing={previous !== undefined && comment.author === previous.author}
                >
                  <p className="wrap-break-word whitespace-pre-wrap">{comment.text}</p>
                </ReviewMessage>
              );
            })}
          </ol>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft?.text.trim()) return;
              const failure = onPost(quote, draft.text.trim(), draft.source);
              setError(failure);
              if (!failure) setDraft(undefined);
            }}
          >
            <textarea
              aria-label="Reply to discussion"
              placeholder="Reply…"
              className="field-sizing-content min-h-14 w-full resize-y rounded-md border border-input bg-background px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              value={draft?.text ?? ""}
              onChange={(event) => {
                setDraft({
                  text: event.target.value,
                  source: error ? source : (draft?.source ?? source),
                });
                setError(undefined);
              }}
              onKeyDown={(event) => {
                if (
                  (event.metaKey || event.ctrlKey) &&
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {error && (
              <p role="status" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <Button size="xs" type="submit" disabled={!draft?.text.trim()}>
                Post comment
              </Button>
            </div>
          </form>
        </>
      )}
    </article>
  );
}

function ReviewMessage({
  author,
  date,
  continuing,
  children,
}: {
  author: string | undefined;
  date: string | undefined;
  continuing?: boolean;
  children: ReactNode;
}) {
  const name = author ?? "You";
  return (
    <li className="flex min-w-0 items-start gap-2">
      {continuing ? (
        <span className="w-7 shrink-0" aria-label={name} />
      ) : (
        <ReviewAvatar name={name} />
      )}
      <div className="min-w-0 space-y-1">
        {(!continuing || date) && (
          <div>
            {!continuing && <p className="wrap-break-word text-xs font-medium leading-4">{name}</p>}
            {date && <ReviewTimestamp value={date} />}
          </div>
        )}
        {children}
      </div>
    </li>
  );
}

function ReviewTimestamp({ value }: { value: string }) {
  const timed = value.includes("T");
  const date = new Date(timed ? value : value + "T00:00:00");
  if (Number.isNaN(date.valueOf()))
    return <p className="text-[11px] text-muted-foreground">{value}</p>;
  const now = new Date();
  const day =
    date.toDateString() === now.toDateString()
      ? "Today"
      : date.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
        });
  return (
    <time
      className="block text-[11px] leading-4 text-muted-foreground"
      dateTime={value}
      title={value}
    >
      {timed
        ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) + " "
        : ""}
      {day}
    </time>
  );
}

function ReviewAvatar({ name }: { name: string }) {
  const variant = /\b(?:claude|anthropic|haiku|sonnet|opus)\b/i.test(name)
    ? "claude"
    : /\b(?:codex|gpt|openai)\b/i.test(name)
      ? "codex"
      : /\b(?:agent|gemini|antigravity|opencode|hermes|deepseek|qwen)\b/i.test(name)
        ? "agent"
        : undefined;
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold"
      data-review-avatar={variant}
      aria-hidden="true"
    >
      {variant ? (
        <span className="t3-review-robot">
          <i />
          <i />
        </span>
      ) : (
        name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase())
          .join("")
      )}
    </span>
  );
}
