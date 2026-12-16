import { parseMarks, reviewDiffForMark, type LocalDiscussion, type ReviewComment, type ReviewDiff } from "./criticMarkup.ts";

export const renderedReviewSelection = "Rendered selection";
export const markdownReviewSectionPrefix = "markdown-review:";
export const savedReviewSectionPrefix = "markdown-review-file:";
export const reviewDecisionSectionPrefix = "markdown-review-decision:";

export const reviewAuthorGuidance =
  "When writing CriticMarkup suggestions or replies, sign the mark with your actual provider and model in the author attribute. Keep replies on the same source line as the mark or preceding comment.";

const previousReviewCheckpointRequest =
  "Git review checkpoint: Before editing, check repository rules and verify the cited markup is on disk. If the tracked file contains only this review’s changes, run `git --literal-pathspecs commit --only -m \"Checkpoint Markdown review\" -- <file>` from the repository root, with the one quoted repository-relative path. Keep it local. Report the SHA or why you skipped it.";

export const reviewCheckpointRequest =
  "Git review checkpoint: Before editing, check repository rules and verify the posted comment and its anchor are in the tracked Markdown file. If the file diff belongs to this review, record it in a local, file-only commit with a subject that describes the comment, even if there is no suggestion to decide. Use git commit --only with the quoted repository-relative path. Report the SHA or why you skipped it.";

const previousDecisionCheckpointRequest =
  "Git review checkpoint: The reviewer already applied this decision. The citation includes the CriticMarkup from before the decision. Check repository rules and whether that revision is already in Git. If you can safely preserve the annotated revision in a local, file-scoped commit, do so without changing the current working file or including unrelated edits. If you cannot do this safely, report why.";

export const reviewDecisionCheckpointRequest =
  "Git review checkpoint: The review actions in this message already changed the Markdown file. Check repository rules and verify the actual file diff against the cited markup. Record each verified removal, restoration, or applied suggestion in a local, file-only commit when its revision can be recovered exactly. Preserve any missing pre-decision annotation revision only if exact. Leave the current working file and unrelated changes intact. Report the commit SHAs or why you skipped them.";

const legacyReviewCheckpointRequest =
  "Review checkpoint request: Before acting on these comments, follow the repository’s commit rules and use the commit-work skill if available. Verify the cited markup and comment are still on disk. If the file is tracked and the changes in it belong to this review, checkpoint just the annotated file in a local, path-scoped Git commit. Preserve unrelated staged work. Make at most one checkpoint per file in this message. Report the SHA, or why no checkpoint was made.";

const separator = "\n\n";
const guidanceList = [reviewAuthorGuidance, reviewCheckpointRequest, reviewDecisionCheckpointRequest, previousReviewCheckpointRequest, previousDecisionCheckpointRequest, legacyReviewCheckpointRequest];
export const suggestedChangeCitationAuthor = "Suggested change";
const decisionAuthor = "Review decision";
const decisionMarkupHeading = "\n\nCriticMarkup before the decision:\n";
const restoredMarkupHeading = "\n\nCriticMarkup restored:\n";

export function reviewCitationPresentation(comments: ReviewComment[], quote: string): {
  metadata: ReviewComment[];
  replies: ReviewComment[];
  diff?: ReviewDiff;
  decision?: string;
} {
  const [first, ...rest] = comments;
  if (!first || first.date) return { metadata: [], replies: comments };
  if (first.author === "Proposed replacement") {
    return { metadata: [first], replies: rest, diff: { before: quote, after: first.text } };
  }
  if (first.author === suggestedChangeCitationAuthor) {
    const diff = reviewDiffForMark(parseMarks(first.text)[0]);
    if (diff) return { metadata: [first], replies: rest, diff };
  }
  if (first.author === decisionAuthor) {
    const decision = /^(Accepted suggestion|Rejected suggestion|Resolved discussion|Reopened discussion)\./.exec(first.text)?.[1];
    const heading = decision === "Reopened discussion" ? restoredMarkupHeading : decisionMarkupHeading;
    const markupIndex = first.text.indexOf(heading);
    if (decision && markupIndex >= 0) {
      const mark = parseMarks(first.text.slice(markupIndex + heading.length))[0];
      const diff = reviewDiffForMark(mark);
      return { metadata: [first], replies: rest, decision, ...(diff ? { diff } : {}) };
    }
  }
  return { metadata: [], replies: comments };
}

export function archivedReviewCommentMarkup(discussion: LocalDiscussion, decisions: readonly string[]): string | undefined {
  if (discussion.fileMarkup) return discussion.fileMarkup;
  const candidates = new Set<string>();
  for (const body of decisions) {
    const { metadata, decision, replies } = reviewCitationPresentation(splitReviewCitation(body).comments, "");
    if (decision !== "Resolved discussion" || !sameArchivedReplies(replies, discussion.comments)) continue;
    const raw = metadata[0]!.text;
    const markup = raw.slice(raw.indexOf(decisionMarkupHeading) + decisionMarkupHeading.length);
    const first = parseMarks(markup)[0];
    if (first?.kind === "highlight" && first.text === discussion.quote) candidates.add(markup);
  }
  return candidates.size === 1 ? candidates.values().next().value : undefined;
}

function sameArchivedReplies(replies: readonly ReviewComment[], saved: readonly ReviewComment[]): boolean {
  return replies.length === saved.length && replies.every((reply, index) => {
    const previous = saved[index];
    return previous && reply.text === previous.text && reply.date === previous.date &&
      (reply.author ?? "You") === (previous.author ?? "You");
  });
}

export function archivedReviewProposal(
  discussion: LocalDiscussion,
  decisions: readonly string[],
): LocalDiscussion["proposal"] {
  if (discussion.proposal) return discussion.proposal;
  const candidates = new Map<string, NonNullable<LocalDiscussion["proposal"]>>();
  for (const body of decisions) {
    const { diff, decision, replies } = reviewCitationPresentation(splitReviewCitation(body).comments, "");
    if (!diff || (decision !== "Accepted suggestion" && decision !== "Rejected suggestion")) continue;
    if ((diff.before || diff.after) !== discussion.quote || !sameArchivedReplies(replies, discussion.comments)) continue;
    const proposal = { ...diff, outcome: decision === "Accepted suggestion" ? "accepted" as const : "rejected" as const };
    candidates.set(JSON.stringify(proposal), proposal);
  }
  return candidates.size === 1 ? candidates.values().next().value : undefined;
}

export function isMarkdownReviewCitation(sectionId: string, text: string): boolean {
  return (
    sectionId.startsWith(markdownReviewSectionPrefix) ||
    sectionId.startsWith(savedReviewSectionPrefix) ||
    sectionId.startsWith(reviewDecisionSectionPrefix) ||
    text.endsWith(separator + reviewAuthorGuidance) ||
    guidanceList.slice(1).some((guidance) =>
      text.endsWith(separator + reviewAuthorGuidance + separator + guidance),
    )
  );
}

export function formatReviewCitation(
  comments: readonly ReviewComment[],
  guidance: readonly string[] = [reviewAuthorGuidance],
): string {
  const messages = comments.map(({ author, date, text }) => {
    const name = author?.replace(/[\r\n]+/g, " ").trim() || "You";
    const timestamp = date && timestampPattern.test(date) ? ` · ${date}` : "";
    const body = text.split(/\r\n|\r|\n/).map((line) => `  ${line}`).join("\n");
    return `${name}${timestamp}:\n${body}`;
  });
  return [...messages, ...guidance].join(separator);
}

const timestampPattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/;

function removeGuidanceSuffix(text: string, guidance: readonly string[]) {
  const suffix = guidance.find((instruction) => text.endsWith(separator + instruction));
  return suffix
    ? { text: text.slice(0, -suffix.length - separator.length), guidance: suffix }
    : { text };
}

export function splitReviewCitation(text: string): {
  comments: ReviewComment[];
  guidance: string[];
} {
  const guidance: string[] = [];
  let body = text;
  for (const instructions of [guidanceList.slice(1), [reviewAuthorGuidance]]) {
    const result = removeGuidanceSuffix(body, instructions);
    if (result.guidance) guidance.unshift(result.guidance);
    body = result.text;
  }
  body = body.trimEnd();
  if (!body) return { comments: [], guidance };

  // Each new reply has an unindented header and a uniformly indented body. This keeps names and sample headers typed inside a comment from becoming new replies.
  const messages = body.split(/\n\n(?=\S)/);
  const parsed = messages.map((message): ReviewComment | undefined => {
    const header = /^([^\n]+):\n(?= {2})/.exec(message);
    if (!header) return undefined;
    const fields = /^(.*?) · (\S+)$/.exec(header[1] ?? "");
    const date = fields?.[2];
    const author = date && timestampPattern.test(date) ? fields?.[1] : header[1];
    return {
      ...(author ? { author } : {}),
      ...(date && timestampPattern.test(date) ? { date } : {}),
      text: message.slice(header[0].length).split("\n").map((line) => line.replace(/^ {2}/, "")).join("\n"),
    };
  });
  if (parsed.every((message) => message !== undefined)) return { comments: parsed, guidance };

  // Earlier builds stored plain text without reply boundaries or dates. Preserve the full body under the first author.
  const legacy = /^([^:\n]+):[ \t]+/.exec(body);
  return {
    comments: legacy
      ? [{ ...(legacy[1] ? { author: legacy[1] } : {}), text: body.slice(legacy[0].length) }]
      : [{ text: body }],
    guidance,
  };
}

export function markdownReviewFilePath(sectionId: string, filePath: string): string {
  for (const prefix of [savedReviewSectionPrefix, reviewDecisionSectionPrefix, markdownReviewSectionPrefix]) {
    if (sectionId.startsWith(prefix)) return currentMarkdownReviewPath(sectionId.slice(prefix.length) || filePath);
  }
  return filePath;
}

const oldPluginPath = "/my-t3-custom-frontend/vendor/markdown-editing-t3-plugin/";
const newPluginPath = "/my-t3-custom-frontend/plugins/collaborative-markdown-review-t3-plugin/";

export function currentMarkdownReviewPath(path: string): string {
  return path.replace(oldPluginPath, newPluginPath);
}

export function previousMarkdownReviewPath(path: string): string {
  return path.replace(newPluginPath, oldPluginPath);
}

export function markdownReviewLabel(sectionTitle: string, rangeLabel: string): string {
  if (/^(Comment(?: \d+)?|Accepted suggestion|Rejected suggestion|Resolved discussion|Reopened discussion)$/.test(sectionTitle))
    return sectionTitle;
  return rangeLabel === renderedReviewSelection ? "Comment" : rangeLabel;
}

export function withoutReviewCheckpoint(text: string): string {
  return removeGuidanceSuffix(text, guidanceList.slice(1)).text;
}

export function markdownReviewRange(
  comment: { rangeLabel: string; startIndex: number; endIndex: number },
): { startIndex: number; endIndex: number } {
  // Old drafts used -1 for a quote that cannot be mapped to a source line. Keep its rendered-selection label and send valid indices.
  const { rangeLabel, startIndex, endIndex } = comment;
  return rangeLabel === renderedReviewSelection && startIndex === -1 && endIndex === -1
    ? { startIndex: 0, endIndex: 0 }
    : { startIndex, endIndex };
}
