import { PanelRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  appendReviewComment, commentMarkup, lineAt, parseMarks, previewMarkdown,
  resolveSuggestion, reviewEntries, uniquePassage, type ReviewEntry,
} from "./criticMarkup";
import { FileExplorerPane } from "./FileExplorerPane";
import "./markdownReview.css";

type Citation = { quote: string; text: string; startLine: number; endLine: number };

export function MarkdownReview({
  source, readOnly, onSave, onCite, render,
}: {
  source: string;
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
  const [draft, setDraft] = useState<{ quote: string; source: string; offset?: number }>();
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const marks = useMemo(() => parseMarks(source), [source]);
  const entries = useMemo(() => reviewEntries(source, marks), [source, marks]);
  const preview = useMemo(() => previewMarkdown(source, marks, entries), [source, marks, entries]);

  useEffect(() => {
    if (!showReviewPane || !selectedReview) return;
    const rail = pane.current;
    const card = rail?.querySelector<HTMLElement>(`[data-review-card="${selectedReview.offset}"]`);
    if (!rail || !card) return;
    const distance = card.getBoundingClientRect().top - rail.getBoundingClientRect().top;
    rail.scrollTop += distance - (paneHeader.current?.offsetHeight ?? 0) - 12;
    card.focus({ preventScroll: true });
  }, [selectedReview, showReviewPane]);

  useEffect(() => {
    const modal = dialog.current;
    if (draft && modal && !modal.open) modal.showModal();
  }, [draft]);

  function begin(quote: string, offset: number | undefined) {
    setDraft({ quote, source, ...(offset === undefined ? {} : { offset }) });
    setText("");
    setStatus("");
  }

  function beginSelection() {
    const selection = surface.current?.ownerDocument.getSelection();
    if (!selection?.rangeCount || !surface.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      return;
    }
    const quote = selection.toString().trim();
    if (!quote) return;
    begin(quote, uniquePassage(source, quote, marks));
    selection.removeAllRanges();
  }

  function openReview(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    const mark = target.closest<HTMLElement>("[data-t3-review-target]");
    if (!mark || !surface.current?.contains(mark)) return false;
    const offset = Number(mark.dataset.t3ReviewTarget);
    if (!entries.some((entry) => entry.offset === offset)) return false;
    setShowReviewPane(true);
    setSelectedReview({ offset });
    return true;
  }

  function cite(quote: string, comment: string, offset: number | undefined, end = offset) {
    const startLine = offset === undefined ? 0 : lineAt(source, offset);
    const endLine = end === undefined ? startLine : lineAt(source, end);
    onCite({ quote, text: comment, startLine, endLine });
    setStatus("Added to the chat draft.");
  }

  function save() {
    if (!draft || readOnly) return;
    if (draft.source !== source) {
      setStatus("The file changed. Select the passage again before saving.");
      return;
    }
    const markup = commentMarkup(text, author.trim());
    if (!markup || !author.trim()) {
      setStatus("Enter an author and a single-line comment without CriticMarkup delimiters.");
      return;
    }
    const start = draft.offset;
    if (start === undefined) return;
    const next = source.slice(0, start) + "{==" + draft.quote + "==}" + markup + source.slice(start + draft.quote.length);
    if (!onSave(source, next)) {
      setStatus("The file changed. Select the passage again before saving.");
      return;
    }
    cite(draft.quote, text.trim(), start, start + draft.quote.length - 1);
    setDraft(undefined);
    setStatus("Added to the chat draft. File save queued.");
  }

  function postComment(entry: ReviewEntry, quote: string, comment: string, expected: string) {
    if (source !== expected) return "The file changed. Review the current thread and edit your draft before posting.";
    if (!readOnly) {
      const markup = commentMarkup(comment, author.trim());
      if (!markup || !author.trim()) return "Enter your name and a single-line comment without CriticMarkup delimiters.";
      const next = appendReviewComment(source, entry, markup);
      if (next === source || !onSave(source, next)) return "The file changed. Review the current thread and edit your draft before posting.";
    }
    const history = entry.comments.map((item) => `${item.author ?? "Unattributed"}: ${item.text}`);
    const context = entry.suggestion?.replacement === undefined
      ? history : [`Proposed replacement: ${entry.suggestion.replacement}`, ...history];
    context.push(`${author.trim() || "Your comment"}: ${comment.trim()}`);
    cite(quote, context.join("\n"), entry.offset, (entry.anchor?.end ?? entry.comments[0]?.end ?? entry.offset + 1) - 1);
    if (!readOnly) setStatus("Added to the chat draft. File save queued.");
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
    setStatus(accept ? "Suggestion accepted." : "Suggestion rejected.");
  }

  const button = "rounded border px-2 py-1 text-xs disabled:opacity-50";
  const field = "w-full rounded border bg-background p-2 text-sm";

  return (
    <section className="t3-markdown-review flex min-h-0 flex-1 flex-col" aria-label="Markdown review">
      <div className="flex shrink-0 items-center justify-end gap-2 border-b border-border/60 px-3 py-1">
        {status && <span className="mr-auto text-xs" role="status">{status}</span>}
        <button
          type="button"
          className="flex items-center gap-1.5 rounded px-2 py-1 text-xs hover:bg-muted aria-expanded:bg-muted"
          aria-expanded={showReviewPane}
          aria-controls={showReviewPane ? paneId : undefined}
          onClick={() => setShowReviewPane(!showReviewPane)}
        >
          <PanelRight className="size-3.5" aria-hidden="true" />
          Review
        </button>
      </div>
      {draft && (
        <dialog
          ref={dialog}
          aria-labelledby="markdown-review-dialog-title"
          className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40"
          onCancel={() => setDraft(undefined)}
        >
          <form className="space-y-3 p-4" onSubmit={(event) => {
            event.preventDefault();
            if (!text.trim()) return;
            const offset = draft.source === source ? draft.offset : undefined;
            cite(draft.quote, text.trim(), offset, offset === undefined ? undefined : offset + draft.quote.length - 1);
            setDraft(undefined);
          }}>
            <h2 id="markdown-review-dialog-title" className="text-sm font-medium">
              Comment on selection
            </h2>
            <blockquote className="max-h-32 overflow-auto border-l pl-2 text-sm">{draft.quote}</blockquote>
            <label className="block text-xs">Comment
              <textarea className={field} autoFocus value={text} onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </label>
            {!readOnly && draft.offset !== undefined &&
              <label className="block text-xs">Author for document saves<input className={field} value={author} onChange={(event) => setAuthor(event.target.value)} /></label>}
            {status && <p className="text-xs" role="status">{status}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button className={button} type="button" onClick={() => setDraft(undefined)}>Cancel</button>
              {!readOnly && draft.offset !== undefined &&
                <button className={button} type="button" disabled={!text.trim()} onClick={save}>Save to document</button>}
              <button className={button + " bg-foreground text-background"} type="submit" disabled={!text.trim()}>
                Add comment
              </button>
            </div>
          </form>
        </dialog>
      )}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          ref={surface}
          onPointerUp={(event) => { if (event.button === 0 && !draft) beginSelection(); }}
          onClick={(event) => {
            if (!draft && event.currentTarget.ownerDocument.getSelection()?.isCollapsed && openReview(event.target)) {
              event.preventDefault();
            }
          }}
          onKeyDown={(event) => {
            if (!draft && (event.key === "Enter" || event.key === " ") && openReview(event.target)) {
              event.preventDefault();
            }
          }}
          onKeyUp={(event) => { if (event.key === "Shift" && !draft) beginSelection(); }}
        >{render(preview)}</div>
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
              {!readOnly && entries.length > 0 && (
                <label ref={paneHeader} className="sticky top-0 z-10 flex items-center gap-2 border-b border-border/60 bg-background px-3 py-2 text-xs">
                  Your name
                  <input className="min-w-0 flex-1 rounded-sm border px-2 py-1" autoComplete="name"
                    value={author} onChange={(event) => setAuthor(event.target.value)} />
                </label>
              )}
              <div className="space-y-3 p-3">
                {entries.length === 0 && <p className="text-sm text-muted-foreground">No comments or suggested edits.</p>}
                {entries.map((entry, index) => (
                  <ReviewCard
                    key={entry.offset}
                    entry={entry}
                    number={index + 1}
                    source={source}
                    readOnly={readOnly}
                    selected={selectedReview?.offset === entry.offset}
                    onPost={(quote, comment, expected) => postComment(entry, quote, comment, expected)}
                    onDecision={(accept) => decide(entry, accept)}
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
  entry, number, source, readOnly, selected, onPost, onDecision,
}: {
  entry: ReviewEntry;
  number: number;
  source: string;
  readOnly: boolean;
  selected: boolean;
  onPost: (quote: string, text: string, expected: string) => string | undefined;
  onDecision: (accept: boolean) => void;
}) {
  const [draft, setDraft] = useState<{ text: string; source: string }>();
  const [error, setError] = useState<string>();
  const { anchor, comments, suggestion, offset } = entry;
  const line = lineAt(source, offset);
  const quote = anchor?.text ?? source.split(/\r\n|\r|\n/)[line - 1]?.trim() ?? "";
  const title = suggestion ? "Suggested edit" : `Comment ${number}`;
  const action = "min-h-6 rounded-sm border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50";

  return (
    <article
      aria-label={`${title}, line ${line}`}
      className="space-y-3 rounded-sm border border-border bg-background p-3 text-sm outline-none data-[selected=true]:border-ring data-[selected=true]:ring-2 data-[selected=true]:ring-ring/45"
      data-review-card={offset}
      data-selected={selected}
      tabIndex={-1}
    >
      <h3 className="text-xs font-medium">{title} · Line {line}</h3>
      {suggestion ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{suggestion.author ?? "Unattributed"}{suggestion.date ? ` · ${suggestion.date}` : ""}</p>
          <p className="wrap-break-word">
            {suggestion.kind !== "add" && <del data-t3-review-mark="deletion">{suggestion.text}</del>}
            {suggestion.kind === "replace" && " "}
            {suggestion.kind !== "delete" && <ins data-t3-review-mark="addition">{suggestion.replacement ?? suggestion.text}</ins>}
          </p>
          {!readOnly && <div className="flex flex-wrap gap-2">
            <button className={action} type="button" onClick={() => onDecision(true)}>Accept</button>
            <button className={action} type="button" onClick={() => onDecision(false)}>Reject</button>
          </div>}
        </div>
      ) : anchor && <blockquote className="wrap-break-word border-l-2 border-border pl-2 text-muted-foreground">{quote}</blockquote>}
      {comments.length > 0 && (
        <ol className="space-y-3 border-t border-border/60 pt-3">
          {comments.map((comment) => (
            <li className="flex gap-2" key={comment.start}>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium" aria-hidden="true">
                {comment.author?.trim()[0]?.toUpperCase() ?? "?"}
              </span>
              <div className="min-w-0">
                <p className="wrap-break-word text-xs font-medium">{comment.author ?? "Unattributed"}</p>
                {comment.date && <p className="text-[11px] text-muted-foreground">{comment.date}</p>}
                <p className="mt-1 wrap-break-word whitespace-pre-wrap">{comment.text}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        if (!draft?.text.trim()) return;
        const failure = onPost(quote, draft.text, draft.source);
        setError(failure);
        if (!failure) setDraft(undefined);
      }}>
        <label className="block space-y-1 text-xs">
          <span>Comment</span>
          <textarea
            className="min-h-16 w-full rounded-sm border border-border bg-background p-2 text-sm"
            value={draft?.text ?? ""}
            onChange={(event) => {
              setDraft({ text: event.target.value, source: error ? source : draft?.source ?? source });
              setError(undefined);
            }}
          />
        </label>
        {error && <p role="status" className="text-xs">{error}</p>}
        <div className="flex justify-end">
          <button className={action + " bg-foreground text-background hover:bg-foreground/90"} type="submit" disabled={!draft?.text.trim()}>
            {readOnly ? "Add comment to chat" : "Post comment"}
          </button>
        </div>
      </form>
    </article>
  );
}
