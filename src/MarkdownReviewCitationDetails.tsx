import { useState } from "react";
import { Button } from "../ui/button";
import { ReviewInlineDiff, ReviewMessage, ReviewQuote } from "./MarkdownReviewMessage";
import { formatReviewCitation, reviewCitationPresentation, splitReviewCitation } from "./markdownReviewCitation";
import "./markdownReview.css";

export function MarkdownReviewCitationDetails({
  filePath,
  quote,
  text,
  onOpenFile,
  onRevealQuote,
  onSave,
  onCancel,
}: {
  filePath: string;
  quote: string;
  text: string;
  onOpenFile?: () => void;
  onRevealQuote?: () => void;
  onSave?: (text: string) => boolean;
  onCancel?: () => void;
}) {
  const { comments, guidance } = splitReviewCitation(text);
  const { diff, decision, metadata, replies } = reviewCitationPresentation(comments, quote);
  const [draft, setDraft] = useState(replies.at(-1)?.text ?? "");
  const [error, setError] = useState(false);
  const fileName = filePath.replaceAll("\\", "/").split("/").at(-1) ?? filePath;
  const quoteContents = diff ? <ReviewInlineDiff {...diff} /> : quote;
  const quotedPassage = quote || diff ? (
    <ReviewQuote>
      {onRevealQuote && quote ? (
        <button type="button" aria-label="Show quoted passage in file" onClick={onRevealQuote}
          className="block w-full cursor-pointer rounded-sm text-start hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[plain=true]:underline data-[plain=true]:decoration-dotted data-[plain=true]:underline-offset-2"
          data-plain={!diff}>
          {quoteContents}
        </button>
      ) : quoteContents}
    </ReviewQuote>
  ) : null;
  const visibleReplies = onSave ? replies.slice(0, -1) : replies;
  const replyList = visibleReplies.length > 0 && (
    <ol className="space-y-2.5">
      {visibleReplies.map(({ author, date, text }, index) => (
        <ReviewMessage key={index} author={author} date={date}
          continuing={index > 0 && visibleReplies[index - 1]?.author === author}>
          <p className="wrap-break-word whitespace-pre-wrap">{text}</p>
        </ReviewMessage>
      ))}
    </ol>
  );
  if (onSave) {
    return (
      <form
        className="max-h-[min(65vh,32rem)] space-y-3 overflow-y-auto p-2"
        onKeyDown={(event) => {
          if (event.key !== "Escape") event.stopPropagation();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!draft.trim()) return;
          const edited = { ...replies.at(-1), text: draft.trim() };
          const next = formatReviewCitation([...metadata, ...visibleReplies, edited], guidance);
          setError(!onSave(next));
        }}
      >
        {quotedPassage}
        {replyList}
        <textarea
          aria-label="Edit draft review comment"
          className="field-sizing-content min-h-24 w-full resize-y rounded-md border border-input bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        {error && <p role="alert" className="text-xs text-destructive">The citation moved or the edit is too long.</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" size="xs" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" size="xs" disabled={!draft.trim()}>Save</Button>
        </div>
      </form>
    );
  }
  return (
    <div className="max-h-[min(65vh,32rem)] space-y-3 overflow-y-auto rounded-lg border border-border bg-background p-3 text-sm">
      {onOpenFile ? (
        <button type="button" onClick={onOpenFile} title={filePath}
          className="block max-w-full cursor-pointer truncate rounded-sm text-xs font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">
          {fileName}
        </button>
      ) : (
        <div className="truncate text-xs font-medium" title={filePath}>{fileName}</div>
      )}
      {decision && <p className="text-xs font-medium text-muted-foreground">{decision}</p>}
      {quotedPassage}
      {replyList}
      {(guidance.length > 0 || decision) && (
        <details className="space-y-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
            Agent instructions
          </summary>
          {decision && <p className="wrap-break-word whitespace-pre-wrap">{metadata[0]?.text}</p>}
          {guidance.map((instruction) => (
            <p key={instruction} className="wrap-break-word">{instruction}</p>
          ))}
        </details>
      )}
    </div>
  );
}
