import * as Schema from "effect/Schema";
import { CheckIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { readLocalStorageValue, useLocalStorage, writeLocalStorageValue } from "~/hooks/useLocalStorage";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import {
  appendReviewComment,
  commentMarkup,
  discussionComments,
  isResolvedDiscussion,
  lineAt,
  parseMarks,
  previewMarkdown,
  resolveCommentThread,
  resolveSuggestion,
  restoreCommentThread,
  reviewDiffForMark,
  reviewEntries,
  sourceAnchor,
  uniquePassage,
  withLocalDiscussions,
  type LocalDiscussion,
  type ReviewEntry,
  type SourceAnchor,
} from "./criticMarkup";
import { FileExplorerPane } from "./FileExplorerPane";
import { MarkdownReviewSelection, reviewTarget } from "./MarkdownReviewSelection";
import { MarkdownReviewIcon } from "./MarkdownReviewIcon";
import { ReviewInlineDiff, ReviewMessage, ReviewQuote, ReviewTimestamp } from "./MarkdownReviewMessage";
import { archivedReviewCommentMarkup, archivedReviewProposal, formatReviewCitation, suggestedChangeCitationAuthor } from "./markdownReviewCitation";
import { renderedReviewImage, renderedReviewLocation, renderedReviewRanges } from "./markdownReviewRenderedSelection";
import { finishMarkdownReviewReveal, type MarkdownReviewReveal, type MarkdownReviewTarget } from "./markdownReviewReveal";
import { useAutoArchiveDetachedReviews, useReviewAuthor, useReviewAutoCommit, useReviewGitCheckpoints } from "./markdownReviewPreferences";
import type { ReviewCommitRequest } from "./markdownReviewAutoCommit";
import "./markdownReview.css";

type Citation = {
  quote: string;
  text: string;
  startLine: number;
  endLine: number;
  savedToFile: boolean;
  label: string;
  decision?: boolean;
};
type ReviewAction = "accept" | "reject" | "resolve";
type ReviewChange = {
  offset: number;
  citationId?: string;
  commitSubject?: ReviewCommitRequest["subject"];
  file?: { before: string; after: string };
  local?: { id: string; before: LocalDiscussion | undefined; after: LocalDiscussion | undefined };
};

const localDiscussionSchema = Schema.Struct({
  id: Schema.String,
  quote: Schema.String,
  target: Schema.optionalKey(
    Schema.Struct({
      kind: Schema.Literals(["mark", "text", "rendered", "image"]),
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
  fileMarkup: Schema.optionalKey(Schema.String),
  proposal: Schema.optionalKey(Schema.Struct({
    before: Schema.String,
    after: Schema.String,
    outcome: Schema.Literals(["accepted", "rejected"]),
  })),
  hidden: Schema.optionalKey(Schema.Boolean),
});
const historySchema = Schema.Array(localDiscussionSchema);
const sameDiscussion = Schema.toEquivalence(Schema.UndefinedOr(localDiscussionSchema));
const emptyHistory: readonly LocalDiscussion[] = [];
const emptyDecisions: readonly string[] = [];

function scrollReviewRange(range: Range): boolean {
  const target = range.startContainer.parentElement;
  const view = target?.ownerDocument.defaultView;
  if (!target || !view || !range.getClientRects().length) return false;
  const rect = range.getBoundingClientRect();
  let scroller = target.parentElement;
  while (scroller && (
    scroller.scrollHeight <= scroller.clientHeight ||
    !/^(auto|scroll)$/.test(view.getComputedStyle(scroller).overflowY)
  )) scroller = scroller.parentElement;
  if (scroller) {
    const bounds = scroller.getBoundingClientRect();
    scroller.scrollBy({ top: rect.top - bounds.top - (bounds.height - rect.height) / 2 });
  } else {
    target.scrollIntoView({ block: "center" });
  }
  return true;
}

export function MarkdownReview({
  source,
  documentId,
  legacyDocumentId,
  readOnly,
  onSave,
  onCite,
  onRemoveCitation,
  reveal,
  onRevealQuote,
  decisionCitations = emptyDecisions,
  getRenderedPassages,
  render,
}: {
  source: string;
  documentId: string;
  legacyDocumentId?: string;
  readOnly: boolean;
  onSave: (expected: string, next: string, request?: ReviewCommitRequest) => boolean;
  onCite: (citation: Citation) => string | void;
  onRemoveCitation?: (id: string) => void;
  reveal?: MarkdownReviewReveal | null;
  onRevealQuote?: (quote: string, target?: MarkdownReviewTarget) => void;
  decisionCitations?: readonly string[];
  getRenderedPassages?: (markdown: string) => { text: string; images: readonly string[] };
  render: (preview: ReturnType<typeof previewMarkdown>) => ReactNode;
}) {
  const [showReviewPane, setShowReviewPane] = useState(false);
  const [historyTab, setHistoryTab] = useState<"open" | "resolved">("open");
  const paneId = useId();
  const checkpointLabelId = useId();
  const [selectedReview, setSelectedReview] = useState<{ offset: number }>();
  const pane = useRef<HTMLDivElement>(null);
  const [author] = useReviewAuthor();
  const [autoArchiveDetached] = useAutoArchiveDetachedReviews();
  const [gitCheckpoints, setGitCheckpoints] = useReviewGitCheckpoints();
  const [autoCommit] = useReviewAutoCommit();
  const latestCommit = useRef<ReviewChange | undefined>(undefined);
  const [undo, setUndo] = useState<ReviewChange>();
  const [status, setStatus] = useState("");
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const historyKey = `markdownEditingT3Plugin.history.v1:${documentId}`;
  const [history, setHistory] = useLocalStorage(historyKey, emptyHistory, historySchema);
  useLayoutEffect(() => {
    if (!legacyDocumentId) return;
    const migratedKey = `${historyKey}:migrated`;
    if (readLocalStorageValue(migratedKey, false, Schema.Boolean)) return;
    const legacy = readLocalStorageValue(`markdownEditingT3Plugin.history.v1:${legacyDocumentId}`, emptyHistory, historySchema);
    if (!legacy.length) return;
    writeLocalStorageValue(historyKey, (current) => {
      const existing = new Set(current.map(({ id }) => id));
      return [...current, ...legacy.filter(({ id }) => !existing.has(id))];
    }, emptyHistory, historySchema);
    writeLocalStorageValue(migratedKey, true, false, Schema.Boolean);
  }, [historyKey, legacyDocumentId]);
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
  const renderedPassages = useMemo(
    () => history.length ? getRenderedPassages?.(preview.markdown) : undefined,
    [history.length, preview.markdown, getRenderedPassages],
  );
  const { openEntries, archivedEntries } = useMemo(() => {
    const openEntries: ReviewEntry[] = [];
    const archivedEntries: ArchivedThread[] = [];
    for (const entry of review.entries) {
      const thread = entry.local;
      const target = thread?.target;
      const detached = autoArchiveDetached && entry.offset < 0 && thread && target && renderedPassages &&
        (target.kind === "image"
          ? !renderedPassages.images.includes(target.text)
          : renderedReviewLocation(renderedPassages.text, thread.quote, target) === "missing");
      const resolved = isResolvedDiscussion(entry);
      if (!resolved && !detached) {
        openEntries.push(entry);
      } else if (thread && !thread.hidden) {
        const proposal = archivedReviewProposal(thread, decisionCitations);
        const quote = proposal ? (proposal.outcome === "accepted" ? proposal.after : proposal.before) : thread.quote;
        archivedEntries.push({ entry, thread, proposal, quote, autoArchived: !resolved });
      }
    }
    return { openEntries, archivedEntries };
  }, [review.entries, autoArchiveDetached, renderedPassages, decisionCitations]);
  const renderedRanges = useRef(new Map<number, Range>());

  useLayoutEffect(() => {
    const view = surface?.ownerDocument.defaultView as typeof window | null | undefined;
    const registry = view?.CSS.highlights;
    if (!surface || !view?.Highlight || !registry) return;
    const entries = openEntries.flatMap((entry) =>
      entry.offset < 0 && entry.local
        ? [{
            offset: entry.offset,
            quote: entry.local.quote,
            ...(entry.local.target ? { target: entry.local.target } : {}),
            matchContext: renderedPassages !== undefined &&
              renderedReviewLocation(renderedPassages.text, entry.local.quote) === "ambiguous",
          }]
        : [],
    );
    if (!entries.length) return;
    const name = "t3-markdown-review-passage";
    const highlight = registry.get(name) ?? new view.Highlight();
    registry.set(name, highlight);
    const images = new Set<HTMLImageElement>();
    const update = () => {
      for (const range of renderedRanges.current.values()) highlight.delete(range);
      for (const image of images) image.removeAttribute("data-t3-review-target");
      images.clear();
      renderedRanges.current = renderedReviewRanges(surface, entries);
      for (const range of renderedRanges.current.values()) highlight.add(range);
      for (const { offset, target } of entries) {
        if (target?.kind !== "image") continue;
        const image = renderedReviewImage(surface, target);
        if (image && !images.has(image)) {
          image.dataset.t3ReviewTarget = String(offset);
          images.add(image);
        }
      }
    };
    update();
    const observer = new view.MutationObserver(update);
    observer.observe(surface, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      for (const image of images) image.removeAttribute("data-t3-review-target");
      for (const range of renderedRanges.current.values()) highlight.delete(range);
      renderedRanges.current.clear();
      if (!highlight.size && registry.get(name) === highlight) registry.delete(name);
    };
  }, [surface, openEntries, renderedPassages]);

  useLayoutEffect(() => {
    const view = surface?.ownerDocument.defaultView as typeof window | null | undefined;
    const registry = view?.CSS.highlights;
    if (!showReviewPane || historyTab !== "resolved" || !surface || !view?.Highlight || !registry) return;
    const entries = archivedEntries.filter(({ autoArchived, quote }) => !autoArchived && quote).map(({ entry, thread, quote }) => ({
      offset: entry.offset,
      quote,
      ...(thread.target ? { target: thread.target } : {}),
      matchContext: renderedPassages !== undefined && renderedReviewLocation(renderedPassages.text, quote) === "ambiguous",
    }));
    if (!entries.length) return;
    const name = "t3-markdown-review-resolved";
    const highlight = registry.get(name) ?? new view.Highlight();
    registry.set(name, highlight);
    const ranges = new Set<Range>();
    const images = new Set<HTMLImageElement>();
    const update = () => {
      for (const range of ranges) highlight.delete(range);
      ranges.clear();
      for (const image of images) image.removeAttribute("data-t3-review-resolved");
      images.clear();
      for (const range of renderedReviewRanges(surface, entries).values()) {
        ranges.add(range);
        highlight.add(range);
      }
      for (const { target } of entries) {
        const image = target?.kind === "image" ? renderedReviewImage(surface, target) : undefined;
        if (!image) continue;
        image.dataset.t3ReviewResolved = "";
        images.add(image);
      }
    };
    update();
    const observer = new view.MutationObserver(update);
    observer.observe(surface, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      for (const range of ranges) highlight.delete(range);
      for (const image of images) image.removeAttribute("data-t3-review-resolved");
      if (!highlight.size && registry.get(name) === highlight) registry.delete(name);
    };
  }, [surface, showReviewPane, historyTab, archivedEntries, renderedPassages]);

  useEffect(() => {
    const view = surface?.ownerDocument.defaultView as typeof window | null | undefined;
    const registry = view?.CSS.highlights;
    if (!surface || !view?.Highlight || !registry || !reveal) return;

    let timer: number | undefined;
    let flash: Highlight | undefined;
    const scrollToQuote = () => {
      if (timer !== undefined) return;
      const element = reveal.target?.kind === "image" ? renderedReviewImage(surface, reveal.target)
        : reveal.offset !== undefined ? surface.querySelector(`[data-t3-review-target="${reveal.offset}"]`) : undefined;
      if (element) {
        element.scrollIntoView({ block: "center" });
      } else {
        const range = renderedReviewRanges(surface, [{ ...reveal, offset: 0 }]).get(0);
        if (!range || !scrollReviewRange(range)) return;
        flash = new view.Highlight(range);
        flash.priority = 2;
        registry.set("t3-markdown-review-reveal", flash);
      }
      observer.disconnect();
      timer = view.setTimeout(() => finishMarkdownReviewReveal(reveal), 1_600);
    };
    const observer = new view.MutationObserver(scrollToQuote);
    observer.observe(surface, { childList: true, subtree: true, characterData: true });
    scrollToQuote();
    return () => {
      observer.disconnect();
      if (timer !== undefined) view.clearTimeout(timer);
      if (flash && registry.get("t3-markdown-review-reveal") === flash) {
        registry.delete("t3-markdown-review-reveal");
      }
    };
  }, [surface, reveal]);

  useEffect(() => {
    if (!showReviewPane || !selectedReview || historyTab !== "open") return;
    const rail = pane.current;
    const card = rail?.querySelector<HTMLElement>(`[data-review-card="${selectedReview.offset}"]`);
    if (!rail || !card) return;
    const distance = card.getBoundingClientRect().top - rail.getBoundingClientRect().top;
    rail.scrollTop += distance - 12;
    card.focus({ preventScroll: true });
  }, [historyTab, selectedReview, showReviewPane]);

  function focusReview(offset: number) {
    setShowReviewPane(true);
    setHistoryTab("open");
    setSelectedReview({ offset });
  }

  function openReview(target: EventTarget | null) {
    const offset = reviewTarget(target as Node | null);
    if (offset === undefined || !openEntries.some((entry) => entry.offset === offset)) return false;
    focusReview(offset);
    return true;
  }

  function passageStatus(entry: ReviewEntry, quote: string): PassageStatus {
    if (entry.offset >= 0 && entry.anchor) return "linked";
    const anchor = entry.local?.target;
    if (anchor?.kind === "image") {
      if (surface && renderedReviewImage(surface, anchor)) return "linked";
      const matches = renderedPassages?.images.filter((image) => image === anchor.text).length ?? 0;
      return matches === 1 ? "linked" : matches > 1 ? "ambiguous" : "missing";
    }
    return renderedReviewLocation(renderedPassages?.text ?? source, quote, anchor);
  }

  function revealPassage(entry: ReviewEntry, quote: string) {
    const resolved = isResolvedDiscussion(entry);
    const anchor = entry.local?.target;
    const markOffset = !resolved && entry.offset >= 0 ? entry.offset : undefined;
    const element = markOffset !== undefined ? surface?.querySelector(`[data-t3-review-target="${markOffset}"]`)
      : surface && anchor?.kind === "image" ? renderedReviewImage(surface, anchor) : undefined;
    if (element) {
      element.scrollIntoView({ block: "center" });
      return;
    }
    const range = renderedRanges.current.get(entry.offset);
    if (range && scrollReviewRange(range)) return;
    if (quote) onRevealQuote?.(quote, {
      ...(markOffset !== undefined ? { offset: markOffset } : {}),
      ...(anchor ? { target: anchor } : {}),
      ...(renderedPassages && renderedReviewLocation(renderedPassages.text, quote) === "ambiguous"
        ? { matchContext: true } : {}),
    });
  }

  function localDiscussion(
    entry: ReviewEntry | undefined,
    quote: string,
    start: number | undefined,
    renderedAnchor?: SourceAnchor,
  ): LocalDiscussion {
    if (entry?.local) return entry.local;
    const mark = entry?.anchor ?? entry?.comments[0];
    const target = mark
      ? sourceAnchor(source, mark.start, mark.end, "mark")
      : start === undefined
        ? renderedAnchor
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
    renderedAnchor,
  }: {
    entry?: ReviewEntry | undefined;
    quote: string;
    text: string;
    source: string;
    renderedAnchor?: SourceAnchor;
  }): string | undefined {
    if (source !== expected) return "The file changed. Review the passage and try again.";
    if (isResolvedDiscussion(entry)) return "This discussion was resolved.";
    const authorName = author.trim();
    const date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const start = entry
      ? entry.offset >= 0
        ? entry.offset
        : undefined
      : renderedAnchor?.kind === "image" ? undefined : uniquePassage(source, quote, review.marks);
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
    let updatedHistory = history;
    if (next !== undefined) {
      if (next === source || !onSave(source, next))
        return "The file changed. Review the passage and try again.";
    } else {
      const thread = localDiscussion(entry, quote, start, renderedAnchor);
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
      updatedHistory = saved;
      const index = saved.findIndex(
        (item) => item.id === thread.id && item.comments.some((comment) => comment.id === reply.id),
      );
      if (index < 0)
        return "T3 couldn’t save the comment to review history. Your draft is still here.";
      focusOffset ??= -index - 1;
    }

    const context = entry
      ? discussionComments(entry)
      : [];
    if (entry?.suggestion) {
      context.unshift({
        id: "suggestion",
        author: suggestedChangeCitationAuthor,
        text: source.slice(entry.suggestion.start, entry.suggestion.end),
      });
    }
    context.push({ id: "posted", ...(authorName ? { author: authorName } : {}), date, text });
    const startLine = start === undefined ? 0 : lineAt(source, start);
    const endLine = end === undefined ? startLine : lineAt(source, end - 1);
    setStatus("");
    const nextSource = next ?? source;
    const nextMarks = next === undefined ? marks : parseMarks(next);
    const nextEntries = withLocalDiscussions(
      nextSource, nextMarks, reviewEntries(nextSource, nextMarks), updatedHistory,
    ).entries.filter((item) => !isResolvedDiscussion(item));
    const number = nextEntries.findIndex((item) => item.offset === focusOffset) + 1;
    onCite({
      label: number > 0 ? `Comment ${number}` : "Comment",
      quote,
      text: formatReviewCitation(context),
      startLine,
      endLine,
      savedToFile: next !== undefined,
    });
    if (focusOffset !== undefined) focusReview(focusOffset);
    return undefined;
  }

  function replaceDiscussion(
    id: string,
    expected: LocalDiscussion | undefined,
    next: LocalDiscussion | undefined,
  ): boolean {
    let matched = false;
    setHistory((items) => {
      const present = items.find((item) => item.id === id);
      if (!sameDiscussion(present, expected)) return items;
      matched = true;
      if (!next) return items.filter((item) => item.id !== id);
      return present ? items.map((item) => (item.id === id ? next : item)) : [...items, next];
    });
    const stored = readLocalStorageValue(historyKey, emptyHistory, historySchema);
    return (
      matched &&
      sameDiscussion(
        stored.find((item) => item.id === id),
        next,
      )
    );
  }

  function applyChange(change: ReviewChange, reverse = false): boolean {
    const from = reverse ? "after" : "before";
    const to = reverse ? "before" : "after";
    const { file, local } = change;
    if (file && (readOnly || source !== file[from])) return false;
    if (local && !replaceDiscussion(local.id, local[from], local[to])) return false;
    const subject = !reverse && change.commitSubject;
    if (subject) latestCommit.current = change;
    const request: ReviewCommitRequest | undefined = subject ? {
      subject,
      complete: (sha) => {
        if (sha && change.citationId) onRemoveCitation?.(change.citationId);
        if (latestCommit.current === change) {
          setStatus(sha ? `Review committed as ${sha.slice(0, 8)}.` : "Automatic Git commit skipped. Citation kept in the draft.");
        }
      },
    } : undefined;
    if (file && !onSave(file[from], file[to], request)) {
      if (local) replaceDiscussion(local.id, local[to], local[from]);
      return false;
    }
    return true;
  }

  function reviewAction(entry: ReviewEntry, action: ReviewAction) {
    const fileEntry = fileEntries.find((item) => item.offset === entry.offset);
    const suggestion = entry.suggestion;
    const diff = reviewDiffForMark(suggestion);
    const result = diff ? (action === "accept" ? diff.after : diff.before) : undefined;
    const quote = entry.anchor?.text ?? entry.local?.quote ?? entry.comments[0]?.text ?? "";
    const replies = discussionComments(entry);
    let next: string | undefined;
    if (action === "resolve") {
      if (suggestion) return;
      if (fileEntry && !readOnly) {
        next = resolveCommentThread(source, fileEntry);
        if (next === undefined) return;
      }
    } else {
      if (!suggestion) return;
      if (readOnly) {
        setStatus("Open this file in a writable T3 workspace to apply the suggestion.");
        return;
      }
      next = resolveSuggestion(source, suggestion, action === "accept");
      if (next === undefined) return;
    }

    const archive = diff !== undefined || replies.length > 0;
    const fileEnd = fileEntry?.comments.at(-1)?.end;
    const removedMarkup = action === "resolve" && fileEntry && fileEnd !== undefined && next !== undefined
      ? source.slice(fileEntry.offset, fileEnd)
      : undefined;
    let localChange: ReviewChange["local"];
    if (fileEntry && next === undefined) {
      const dismissal = localDiscussion(entry, quote, undefined);
      localChange = {
        id: dismissal.id,
        before: entry.local,
        after: {
          ...dismissal,
          comments: archive ? dismissal.comments : [],
          resolved: true,
          ...(archive ? {} : { hidden: true }),
        },
      };
    } else if (archive) {
      const thread = localDiscussion(entry, quote, undefined);
      const archivedQuote = result ?? quote;
      const anchor = next !== undefined && archivedQuote && next.startsWith(archivedQuote, entry.offset)
        ? sourceAnchor(next, entry.offset, entry.offset + archivedQuote.length, "text")
        : entry.local?.target?.kind === "mark" ? undefined : entry.local?.target;
      const archived: LocalDiscussion = {
        ...thread,
        quote: archivedQuote,
        comments: replies,
        resolved: true,
        ...(removedMarkup && fileEntry?.anchor?.kind === "highlight" ? { fileMarkup: removedMarkup } : {}),
        ...(diff ? { proposal: { ...diff, outcome: action === "accept" ? "accepted" : "rejected" } } : {}),
      };
      if (anchor) archived.target = anchor;
      else delete archived.target;
      localChange = { id: thread.id, before: entry.local, after: archived };
    } else if (entry.local) {
      localChange = { id: entry.local.id, before: entry.local, after: undefined };
    }

    const change: ReviewChange = {
      offset: entry.offset,
      ...(autoCommit && removedMarkup ? { commitSubject: "Resolve Markdown discussion" } : {}),
      ...(next !== undefined ? { file: { before: source, after: next } } : {}),
      ...(localChange ? { local: localChange } : {}),
    };
    if (!applyChange(change)) {
      setStatus("The document or discussion changed. Review it and try again.");
      return;
    }

    if (suggestion && action !== "resolve") {
      const label = action === "accept" ? "Accepted suggestion" : "Rejected suggestion";
      const end = entry.comments.at(-1)?.end ?? suggestion.end;
      const markup = source.slice(suggestion.start, end);
      const startLine = lineAt(source, suggestion.start);
      const id = onCite({
        label,
        decision: true,
        savedToFile: true,
        quote: result ?? quote,
        startLine,
        endLine: lineAt(source, end - 1),
        text: formatReviewCitation([
          {
            author: "Review decision",
            text: `${label}. Resulting wording: ${result || "(removed)"}\n\nCriticMarkup before the decision:\n${markup}`,
          },
          ...replies,
        ]),
      });
      if (id) change.citationId = id;
    } else if ((gitCheckpoints || autoCommit) && removedMarkup && fileEntry && fileEnd !== undefined) {
      const id = onCite({
        label: "Resolved discussion",
        decision: true,
        savedToFile: true,
        quote,
        startLine: lineAt(source, fileEntry.offset),
        endLine: lineAt(source, fileEnd - 1),
        text: formatReviewCitation([
          { author: "Review decision", text: `Resolved discussion.\n\nCriticMarkup before the decision:\n${removedMarkup}` },
          ...replies,
        ]),
      });
      if (id) change.citationId = id;
    }

    setUndo(change);
    setSelectedReview(undefined);
    setStatus(change.commitSubject ? "Saving review for Git…" : "");
  }

  function reopen(entry: ReviewEntry, quote: string) {
    const thread = entry.local;
    if (!thread || !thread.resolved || passageStatus(entry, quote) !== "linked") return;
    const markup = archivedReviewCommentMarkup(thread, decisionCitations);
    const restored = !readOnly && markup ? restoreCommentThread(source, marks, thread, markup) : undefined;
    const comments = restored ? thread.comments.filter(({ id }) => !id.startsWith("source-")) : thread.comments;
    const after = { ...thread, resolved: false, comments };
    if (restored && markup) {
      const first = parseMarks(markup)[0]!;
      after.target = sourceAnchor(restored.source, restored.offset, restored.offset + first.end, "mark");
    }
    const change: ReviewChange = {
      offset: entry.offset,
      ...(autoCommit && restored ? { commitSubject: "Reopen Markdown discussion" } : {}),
      local: { id: thread.id, before: thread, after: !restored || comments.length ? after : undefined },
      ...(restored ? { file: { before: source, after: restored.source } } : {}),
    };
    if (!applyChange(change)) {
      setStatus("This discussion changed. Try reopening it again.");
      return;
    }
    if (restored && markup) {
      if (gitCheckpoints || autoCommit) {
        const id = onCite({
          label: "Reopened discussion",
          decision: true,
          savedToFile: true,
          quote: thread.quote,
          startLine: lineAt(restored.source, restored.offset),
          endLine: lineAt(restored.source, restored.offset + markup.length - 1),
          text: formatReviewCitation([
            { author: "Review decision", text: `Reopened discussion.\n\nCriticMarkup restored:\n${markup}` },
            ...discussionComments(entry),
          ]),
        });
        if (id) change.citationId = id;
      }
      focusReview(restored.offset);
    } else {
      const current = readLocalStorageValue(historyKey, emptyHistory, historySchema);
      const reopened = withLocalDiscussions(source, marks, fileEntries, current).entries
        .find((item) => item.local?.id === thread.id);
      if (reopened) focusReview(reopened.offset);
    }
    setStatus(change.commitSubject ? "Saving review for Git…" : "");
    setUndo(change);
  }

  function undoAction() {
    if (!undo) return;
    if (!applyChange(undo, true)) {
      setStatus("The document or discussion changed. Undo could not be applied safely.");
      return;
    }
    setStatus(undo.file ? "Review action undone. File save queued." : "Review action undone.");
    if (undo.citationId) onRemoveCitation?.(undo.citationId);
    if (latestCommit.current === undo) latestCommit.current = undefined;
    setUndo(undefined);
    if (undo.local?.before?.resolved) {
      setHistoryTab("resolved");
      setSelectedReview(undefined);
    } else {
      focusReview(undo.offset);
    }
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
        {undo && (
          <Button variant="ghost" size="xs" onClick={undoAction}>
            Undo
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="h-10"
          aria-expanded={showReviewPane}
          aria-controls={showReviewPane ? paneId : undefined}
          onClick={() => setShowReviewPane(!showReviewPane)}
        >
          <MarkdownReviewIcon />
          Review
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          ref={setSurface}
          onClick={(event) => {
            if (!event.currentTarget.ownerDocument.getSelection()?.isCollapsed) return;
            if (openReview(event.target)) {
              event.preventDefault();
              return;
            }
            const { clientX, clientY } = event;
            for (const [offset, range] of renderedRanges.current) {
              if (Array.from(range.getClientRects()).some(
                (rect) => clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom,
              )) {
                event.preventDefault();
                focusReview(offset);
                break;
              }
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
            <div id={paneId} className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                <span id={checkpointLabelId} className="text-xs font-medium">Git tracked changes</span>
                <Switch
                  size="sm"
                  checked={gitCheckpoints}
                  onCheckedChange={setGitCheckpoints}
                  aria-labelledby={checkpointLabelId}
                  title="Ask for a local Git checkpoint when sending review citations"
                />
              </div>
              <div role="group" aria-label="Review discussions" className="flex shrink-0 gap-1 border-b border-border/60 px-3 py-1">
                <Button size="xs" variant={historyTab === "open" ? "secondary" : "ghost"}
                  aria-pressed={historyTab === "open"} onClick={() => setHistoryTab("open")}>
                  Open
                </Button>
                <Button size="xs" variant={historyTab === "resolved" ? "secondary" : "ghost"}
                  aria-pressed={historyTab === "resolved"} onClick={() => setHistoryTab("resolved")}>
                  Resolved
                </Button>
              </div>
              <div ref={pane} className="min-h-0 flex-1 overflow-auto">
                <div className="space-y-3 p-3">
                  {historyTab === "open" ? (
                    openEntries.length === 0
                      ? <p className="text-sm text-muted-foreground">No comments or suggested edits.</p>
                      : openEntries.map((entry, index) => {
                        const diff = reviewDiffForMark(entry.suggestion);
                        const quote = diff?.after || diff?.before || entry.anchor?.text || entry.local?.quote || "";
                        return (
                          <ReviewCard
                            key={entry.offset < 0 ? entry.local?.id : entry.offset}
                            entry={entry}
                            number={index + 1}
                            source={source}
                            selected={selectedReview?.offset === entry.offset}
                            onPost={(quote, text, source) => postComment({ entry, quote, text, source })}
                            onAction={(action) => reviewAction(entry, action)}
                            passage={passageStatus(entry, quote)}
                            onReveal={() => revealPassage(entry, quote)}
                          />
                        );
                      })
                  ) : (
                    archivedEntries.length === 0
                      ? <p className="text-sm text-muted-foreground">No resolved discussions.</p>
                      : archivedEntries.map(({ entry, thread, proposal, quote, autoArchived }) => {
                        return (
                          <ArchivedReviewCard key={thread.id} entry={entry} thread={thread} autoArchived={autoArchived}
                            proposal={proposal} passage={passageStatus(entry, quote)}
                            onReveal={() => revealPassage(entry, quote)} onReopen={() => reopen(entry, quote)} />
                        );
                      })
                  )}
                </div>
              </div>
            </div>
          </FileExplorerPane>
        )}
      </div>
    </section>
  );
}

type PassageStatus = "linked" | "missing" | "ambiguous";
type ArchivedThread = {
  entry: ReviewEntry;
  thread: LocalDiscussion;
  proposal: LocalDiscussion["proposal"];
  quote: string;
  autoArchived: boolean;
};

function ReviewPassageStatus({ passage, image }: { passage: PassageStatus; image: boolean }) {
  if (passage === "linked") return null;
  return <p className="text-xs text-muted-foreground">
    {passage === "ambiguous" ? "Passage couldn’t be located uniquely" : image ? "Image no longer found" : "Text no longer found"}
  </p>;
}

function ArchivedReviewCard({
  entry, thread, proposal, passage, autoArchived, onReveal, onReopen,
}: {
  entry: ReviewEntry;
  thread: LocalDiscussion;
  proposal: LocalDiscussion["proposal"];
  passage: PassageStatus;
  autoArchived: boolean;
  onReveal: () => void;
  onReopen: () => void;
}) {
  const title = autoArchived ? "Archived discussion" : !proposal ? "Resolved discussion" : proposal.outcome === "accepted" ? "Accepted suggestion" : "Rejected suggestion";
  return (
    <article className="space-y-3 rounded-lg border border-border bg-background p-3 text-sm">
      <div className="flex items-center justify-between gap-1">
        <h3 className="text-xs font-medium">
          {passage === "linked" ? (
            <button type="button" className="cursor-pointer hover:underline" onClick={onReveal}>
              {title}
            </button>
          ) : title}
        </h3>
        {!autoArchived && passage === "linked" && (
          <Button size="xs" className="ml-auto" variant="outline" onClick={onReopen}>Reopen discussion</Button>
        )}
      </div>
      <ReviewPassageStatus passage={passage} image={thread.target?.kind === "image"} />
      {proposal ? (
        <ReviewQuote><ReviewInlineDiff {...proposal} /></ReviewQuote>
      ) : thread.quote && <ReviewQuote>{thread.quote}</ReviewQuote>}
      <ol className="space-y-2.5">
        {discussionComments(entry).map(({ id, author, date, text }) => (
          <ReviewMessage key={id} author={author} date={date}>
            <p className="wrap-break-word whitespace-pre-wrap">{text}</p>
          </ReviewMessage>
        ))}
      </ol>
    </article>
  );
}

function ReviewCard({
  entry,
  number,
  source,
  selected,
  onPost,
  onAction,
  passage,
  onReveal,
}: {
  entry: ReviewEntry;
  number: number;
  source: string;
  selected: boolean;
  onPost: (quote: string, text: string, expected: string) => string | undefined;
  onAction: (action: ReviewAction) => void;
  passage: PassageStatus;
  onReveal: () => void;
}) {
  const [draft, setDraft] = useState<{ text: string; source: string }>();
  const [error, setError] = useState<string>();
  const { anchor, suggestion, offset, local } = entry;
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
        <h3 className="text-xs font-medium">
          {passage === "linked" ? (
            <button type="button" className="cursor-pointer hover:underline" onClick={onReveal}>{label}</button>
          ) : label}
        </h3>
        {suggestion ? (
          <div className="flex flex-wrap gap-1.5">
            <Button size="xs" variant="outline" onClick={() => onAction("accept")}>
              Accept
            </Button>
            <Button size="xs" variant="outline" onClick={() => onAction("reject")}>
              Reject
            </Button>
          </div>
        ) : (
          <Button size="xs" variant="ghost-muted" onClick={() => onAction("resolve")}>
            <CheckIcon aria-hidden="true" /> Resolve discussion
          </Button>
        )}
      </div>
      <ReviewPassageStatus passage={passage} image={local?.target?.kind === "image"} />
      {!suggestion && (anchor || local) && (
        <ReviewQuote>{quote}</ReviewQuote>
      )}
      <ol className="space-y-2.5">
        {suggestion && (
          <ReviewMessage author={suggestion.author} date={suggestion.date}>
            <p><ReviewInlineDiff {...reviewDiffForMark(suggestion)!} /></p>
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
    </article>
  );
}
