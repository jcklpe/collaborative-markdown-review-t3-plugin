import { PanelRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { commentMarkup, commentThreads, lineAt, parseMarks, previewMarkdown, resolveSuggestion, uniquePassage } from "./criticMarkup";
import { FileExplorerPane } from "./FileExplorerPane";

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
  const [draft, setDraft] = useState<{ quote: string; source: string; offset?: number; replyAt?: number }>();
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const marks = useMemo(() => parseMarks(source), [source]);
  const suggestions = marks.filter((mark) => mark.kind === "add" || mark.kind === "delete" || mark.kind === "replace");
  const threads = useMemo(() => commentThreads(source, marks), [source, marks]);
  const preview = useMemo(() => previewMarkdown(source, marks, threads), [source, marks, threads]);

  useEffect(() => {
    const modal = dialog.current;
    if (draft && modal && !modal.open) modal.showModal();
  }, [draft]);

  function begin(quote: string, offset: number | undefined, replyAt?: number) {
    setDraft({ quote, source, ...(offset === undefined ? {} : { offset }), ...(replyAt === undefined ? {} : { replyAt }) });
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
    let next: string;
    if (draft.replyAt !== undefined) {
      next = source.slice(0, draft.replyAt) + markup + source.slice(draft.replyAt);
    } else if (start !== undefined) {
      next = source.slice(0, start) + "{==" + draft.quote + "==}" + markup + source.slice(start + draft.quote.length);
    } else {
      setStatus("This selection has no unique plain-text source range. You can still add it to chat.");
      return;
    }
    if (!onSave(source, next)) {
      setStatus("The file changed. Select the passage again before saving.");
      return;
    }
    setDraft(undefined);
    setStatus("Comment queued for save.");
  }

  const button = "rounded border px-2 py-1 text-xs disabled:opacity-50";
  const field = "w-full rounded border bg-background p-2 text-sm";

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Markdown review">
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
            if (draft.replyAt !== undefined) {
              save();
              return;
            }
            const offset = draft.source === source ? draft.offset : undefined;
            cite(draft.quote, text.trim(), offset, offset === undefined ? undefined : offset + draft.quote.length - 1);
            setDraft(undefined);
          }}>
            <h2 id="markdown-review-dialog-title" className="text-sm font-medium">
              {draft.replyAt === undefined ? "Comment on selection" : "Reply to thread"}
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
            {!readOnly && (draft.offset !== undefined || draft.replyAt !== undefined) &&
              <label className="block text-xs">Author for document saves<input className={field} value={author} onChange={(event) => setAuthor(event.target.value)} /></label>}
            {status && <p className="text-xs" role="status">{status}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button className={button} type="button" onClick={() => setDraft(undefined)}>Cancel</button>
              {draft.replyAt === undefined && !readOnly && draft.offset !== undefined &&
                <button className={button} type="button" disabled={!text.trim()} onClick={save}>Save to document</button>}
              <button className={button + " bg-foreground text-background"} type="submit" disabled={!text.trim()}>
                {draft.replyAt === undefined ? "Add comment" : "Save reply"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col [&_[data-t3-review-mark=addition]]:bg-emerald-500/15 [&_[data-t3-review-mark=addition]]:underline [&_[data-t3-review-mark=deletion]]:bg-rose-500/15 [&_[data-t3-review-mark=deletion]]:line-through [&_[data-t3-review-mark=highlight]]:bg-amber-500/20 [&_[data-t3-review-mark=authored]]:bg-sky-500/15 [&_[data-t3-review-mark=comment]]:ml-1 [&_[data-t3-review-mark=comment]]:rounded [&_[data-t3-review-mark=comment]]:bg-muted [&_[data-t3-review-mark=comment]]:px-1 [&_[data-t3-review-mark=comment]]:text-xs"
          ref={surface}
          onPointerUp={(event) => { if (event.button === 0 && !draft) beginSelection(); }}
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
            <div id={paneId} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-auto p-3">
              {!suggestions.length && !threads.length && <p className="text-sm text-muted-foreground">No comments or suggested edits.</p>}
              {suggestions.length > 0 && (
                <section className="space-y-2" aria-label="Suggested edits">
                  <h2 className="text-sm font-medium">Suggested edits</h2>
                  {suggestions.map((mark) => {
                    const rationale = threads.find(({ anchor }) => anchor?.start === mark.start);
                    return (
                      <article className="space-y-1 rounded border p-2 text-sm" key={mark.start}>
                        <p className="text-xs font-medium">{mark.author ?? "Unattributed"} · Line {lineAt(source, mark.start)}</p>
                        {mark.kind !== "add" && <del className="block">{mark.text}</del>}
                        {mark.kind !== "delete" && <ins className="block">{mark.replacement ?? mark.text}</ins>}
                        {rationale?.comments.map((comment) => (
                          <p key={comment.start}>{comment.author ?? "Unattributed"}: {comment.text}</p>
                        ))}
                        {!readOnly && <div className="flex gap-2">
                          {[true, false].map((accept) => (
                            <button className={button} type="button" key={String(accept)} onClick={() => {
                              const next = resolveSuggestion(source, mark, accept);
                              if (next === undefined || !onSave(source, next)) {
                                setStatus("The file changed. Review the updated suggestion first.");
                                return;
                              }
                              setStatus(accept ? "Suggestion accepted." : "Suggestion rejected.");
                            }}>{accept ? "Accept" : "Reject"}</button>
                          ))}
                        </div>}
                      </article>
                    );
                  })}
                </section>
              )}
              {threads.length > 0 && (
                <section className="space-y-3" aria-label="Document comment threads">
                  <h2 className="text-sm font-medium">Comment threads</h2>
                  {threads.map(({ anchor, comments }, index) => {
                    const first = comments[0]!;
                    const last = comments.at(-1)!;
                    const offset = anchor?.start ?? first.start;
                    const quote = anchor?.text ?? source.split(/\r\n|\r|\n/)[lineAt(source, first.start) - 1]?.trim() ?? "";
                    return (
                      <article className="space-y-2 rounded border p-3 text-sm" key={first.start}>
                        <h3 className="font-medium">Comment {index + 1} · Line {lineAt(source, offset)}</h3>
                        {anchor && <blockquote className="border-l pl-2">{quote}</blockquote>}
                        <ol className="space-y-2">
                          {comments.map((comment) => (
                            <li key={comment.start}><span className="text-xs font-medium">{comment.author ?? "Unattributed"}{comment.date ? ` · ${comment.date}` : ""}</span><p className="whitespace-pre-wrap">{comment.text}</p></li>
                          ))}
                        </ol>
                        <div className="flex flex-wrap gap-2">
                          {!readOnly && <button className={button} type="button" onClick={() => begin(quote, offset, last.end)}>Reply to thread</button>}
                          <button className={button} type="button" onClick={() => cite(
                            quote, comments.map((comment) => `${comment.author ?? "Unattributed"}: ${comment.text}`).join("\n"),
                            offset, last.end - 1,
                          )}>Add thread to reply</button>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}
            </div>
          </FileExplorerPane>
        )}
      </div>
    </section>
  );
}
