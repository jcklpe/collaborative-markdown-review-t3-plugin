import assert from "node:assert/strict";
import test from "node:test";
import {
  archivedReviewProposal,
  formatReviewCitation,
  isMarkdownReviewCitation,
  markdownReviewFilePath,
  markdownReviewRange,
  markdownReviewSectionPrefix,
  previousMarkdownReviewPath,
  renderedReviewSelection,
  reviewAuthorGuidance,
  reviewCheckpointRequest,
  reviewCitationPresentation,
  splitReviewCitation,
  withoutReviewCheckpoint,
} from "./markdownReviewCitation.ts";

test("existing citations follow Markdown Review into the plugins folder", () => {
  const previous = "/checkout/my-t3-custom-frontend/vendor/markdown-editing-t3-plugin/README.md";
  const current = "/checkout/my-t3-custom-frontend/plugins/collaborative-markdown-review-t3-plugin/README.md";
  assert.equal(markdownReviewFilePath(markdownReviewSectionPrefix + previous, "README.md"), current);
  assert.equal(previousMarkdownReviewPath(current), previous);
  const independent = "/checkout/another-frontend/vendor/markdown-editing-t3-plugin/README.md";
  assert.equal(markdownReviewFilePath(markdownReviewSectionPrefix + independent, "README.md"), independent);
});

test("a citation keeps attributed replies and their paragraphs separate from agent instructions", () => {
  const comments = [
    { author: "Aslan", date: "2026-12-15T20:26:00Z", text: "First paragraph.\n\nExample:\nA second paragraph." },
    { author: "Codex · GPT-6.2", date: "2026-12-15", text: "I’ll update it." },
  ];
  const citation = formatReviewCitation(comments);
  const withCheckpoint = citation + "\n\n" + reviewCheckpointRequest;
  assert.deepEqual(splitReviewCitation(withCheckpoint), {
    comments,
    guidance: [reviewAuthorGuidance, reviewCheckpointRequest],
  });
  assert.equal(withoutReviewCheckpoint(withCheckpoint), citation);
});

test("existing citations retain a plain quoted passage and hide their appended guidance", () => {
  const old = "Aslan: First paragraph.\n\nSecond paragraph.\n\n" + reviewAuthorGuidance;
  assert.equal(isMarkdownReviewCitation("file:README.md", old), true);
  assert.equal(isMarkdownReviewCitation("file:README.md", "Normal line comment"), false);
  assert.equal(isMarkdownReviewCitation(markdownReviewSectionPrefix + "README.md", "Comment"), true);
  assert.deepEqual(splitReviewCitation(old), {
    comments: [{ author: "Aslan", text: "First paragraph.\n\nSecond paragraph." }],
    guidance: [reviewAuthorGuidance],
  });
});

test("legacy rendered selections use valid wire indices while line citations keep their range", () => {
  assert.deepEqual(markdownReviewRange({
    rangeLabel: renderedReviewSelection, startIndex: -1, endIndex: -1,
  }), { startIndex: 0, endIndex: 0 });
  assert.deepEqual(markdownReviewRange({
    rangeLabel: "L28 to L30", startIndex: 27, endIndex: 29,
  }), { startIndex: 27, endIndex: 29 });
});

test("decision citations recover the original diff for a matching older archive", () => {
  const reply = { author: "Codex", text: "Use the names of the controls." };
  const accepted = formatReviewCitation([
    { author: "Review decision", text: "Accepted suggestion. Resulting wording: accept or reject\n\nCriticMarkup before the decision:\n{~~decide~>accept or reject~~}" },
    reply,
  ]);
  const discussion = { id: "archive", quote: "decide", comments: [{ id: "reply", ...reply }], resolved: true };
  const diff = { before: "decide", after: "accept or reject" };
  const view = reviewCitationPresentation(splitReviewCitation(accepted).comments, "accept or reject");
  assert.deepEqual(view.diff, diff);
  assert.deepEqual(view.replies, [reply]);
  assert.equal(view.metadata[0]?.author, "Review decision");
  assert.deepEqual(archivedReviewProposal(discussion, [accepted, accepted]), { ...diff, outcome: "accepted" });
  assert.equal(archivedReviewProposal({ ...discussion, comments: [] }, [accepted]), undefined);
  assert.equal(archivedReviewProposal(discussion, [
    accepted,
    accepted.replace("Accepted suggestion.", "Rejected suggestion."),
  ]), undefined);
});
