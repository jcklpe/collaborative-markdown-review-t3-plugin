import assert from "node:assert/strict";
import test from "node:test";
import {
  formatReviewCitation,
  isMarkdownReviewCitation,
  markdownReviewRange,
  markdownReviewSectionPrefix,
  renderedReviewSelection,
  reviewAuthorGuidance,
  reviewCheckpointRequest,
  splitReviewCitation,
  withoutReviewCheckpoint,
} from "./markdownReviewCitation.ts";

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
