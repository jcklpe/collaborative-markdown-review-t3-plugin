import type { ReactNode } from "react";
import { ReviewMessage, ReviewQuote } from "./MarkdownReviewMessage";
import { splitReviewCitation } from "./markdownReviewCitation";
import "./markdownReview.css";

export function MarkdownReviewCitationDetails({
  filePath,
  location,
  quote,
  text,
}: {
  filePath: string;
  location: ReactNode;
  quote: string;
  text: string;
}) {
  const { comments, guidance } = splitReviewCitation(text);
  return (
    <div className="max-h-[min(65vh,32rem)] space-y-3 overflow-y-auto rounded-lg border border-border bg-background p-3 text-sm">
      <div>
        <div className="truncate text-xs font-medium" title={filePath}>{filePath}</div>
        <div className="text-xs text-muted-foreground">{location}</div>
      </div>
      {quote && <ReviewQuote>{quote}</ReviewQuote>}
      <ol className="space-y-2.5">
        {comments.map(({ author, date, text }, index) => (
          <ReviewMessage key={index} author={author} date={date}
            continuing={index > 0 && comments[index - 1]?.author === author}>
            <p className="wrap-break-word whitespace-pre-wrap">{text}</p>
          </ReviewMessage>
        ))}
      </ol>
      {guidance.length > 0 && (
        <details className="space-y-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
            Agent instructions
          </summary>
          {guidance.map((instruction) => (
            <p key={instruction} className="wrap-break-word">{instruction}</p>
          ))}
        </details>
      )}
    </div>
  );
}
