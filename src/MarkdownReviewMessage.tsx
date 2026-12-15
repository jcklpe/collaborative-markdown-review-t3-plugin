import type { ReactNode } from "react";
import type { ReviewDiff } from "./criticMarkup";

export function ReviewMessage({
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

export function ReviewTimestamp({ value }: { value: string }) {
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

export function ReviewQuote({ children }: { children: ReactNode }) {
  return (
    <blockquote className="wrap-break-word whitespace-pre-wrap border-l-2 border-border pl-2 text-muted-foreground">
      {children}
    </blockquote>
  );
}

export function ReviewInlineDiff({ before, after }: ReviewDiff) {
  return (
    <span className="t3-markdown-review wrap-break-word whitespace-pre-wrap">
      {before && <del data-t3-review-mark="deletion">{before}</del>}
      {before && after && " "}
      {after && <ins data-t3-review-mark="addition">{after}</ins>}
    </span>
  );
}
