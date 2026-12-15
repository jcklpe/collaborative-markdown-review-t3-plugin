import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { appendReviewComment, commentMarkup, commentThreads, discussionComments, isResolvedDiscussion, parseMarks, previewMarkdown, resolveCommentThread, resolveSuggestion, restoreCommentThread, reviewEntries, sourceAnchor, uniquePassage, withLocalDiscussions } from "./criticMarkup.ts";

test("renders all marks and groups attributed replies on one source line", () => {
  const source = 'A {==span==}{author="Aslan">>First<<} {author="Agent">>Reply<<}\n{>>Other<<}\n{++new++} {--old--} {~~before~>after~~} {=+draft+=}';
  const marks = parseMarks(source);
  const threads = commentThreads(source, marks);
  assert.deepEqual(threads.map((thread) => thread.comments.length), [2, 1]);
  assert.equal(threads[0]?.anchor?.text, "span");
  assert.equal(threads[0]?.comments[1]?.author, "Agent");
  const { markdown } = previewMarkdown(source, marks, reviewEntries(source, marks));
  assert.match(markdown, /data-t3-review-mark="highlight"[^>]*>span<\/span>/);
  assert.match(markdown, /data-t3-review-mark="comment"[^>]*>Comment 1<\/span>/);
  assert.match(markdown, /data-t3-review-mark="addition"[^>]*>new<\/span>/);
  assert.match(markdown, /data-t3-review-mark="deletion"[^>]*>old<\/span>/);
  assert.match(markdown, /data-t3-review-mark="deletion"[^>]*>before<\/span> <span data-t3-review-mark="addition"[^>]*>after<\/span>/);
  assert.match(markdown, / draft$/);
  assert.doesNotMatch(markdown, /data-t3-review-mark="authored"/);
  assert.doesNotMatch(markdown, /First|Reply|author=/);
});

test("keeps code and malformed markup literal and refuses ambiguous anchors", () => {
  const source = "`{++inline++}`\n~~~md\n{++example++}\n~~~\n{author=\"bad++mark++}\nplain phrase\nrepeated repeated";
  assert.deepEqual(parseMarks(source), []);
  assert.equal(uniquePassage(source, "plain phrase", []), source.indexOf("plain phrase"));
  assert.equal(uniquePassage(source, "repeated", []), undefined);
  assert.equal(uniquePassage(source, "example", []), undefined);
  assert.equal(commentMarkup("text with <<} delimiter", "Aslan"), undefined);
});

test("accepts and rejects each suggestion, removing its attached rationale only", () => {
  for (const [marked, accepted, rejected] of [
    ["{++new++}", "new", ""],
    ["{--old--}", "", "old"],
    ["{~~old~>new~~}", "new", "old"],
  ] as const) {
    const source = marked + "{>>why<<} {>>reply<<} rest\n{>>other<<}";
    const [mark] = parseMarks(source);
    assert.ok(mark);
    assert.equal(resolveSuggestion(source, mark, true), accepted + " rest\n{>>other<<}");
    assert.equal(resolveSuggestion(source, mark, false), rejected + " rest\n{>>other<<}");
    assert.equal(resolveSuggestion("stale " + source, mark, true), undefined);
  }
});

test("the in-app sample exercises every kind of review mark", () => {
  const sample = readFileSync(new URL("../examples/markdown-review.md", import.meta.url), "utf8");
  const marks = parseMarks(sample);
  assert.deepEqual([...new Set(marks.map(({ kind }) => kind).filter((kind) => kind !== "authored"))].sort(),
    ["add", "comment", "delete", "highlight", "replace"]);
  const repairTable = commentThreads(sample, marks).find((thread) => thread.anchor?.text === "a repair table");
  assert.equal(repairTable?.comments.length, 2);
});

test("inline edits preserve adjacent words and task offsets without injecting payload HTML", () => {
  const source = 'Bring a card{++ and photo ID++}. We {--always --}have gloves. {++<img src=x>++}\n- [ ] Check stock';
  const marks = parseMarks(source);
  const { markdown, sourceOffset } = previewMarkdown(source, marks, reviewEntries(source, marks));
  assert.match(markdown, /card<span data-t3-review-mark="addition"[^>]*> and photo ID<\/span>\./);
  assert.match(markdown, /deletion"[^>]*>always <\/span>have gloves/);
  assert.match(markdown, /&#60;img src=x&#62;/);
  assert.doesNotMatch(markdown, /<img/);
  assert.equal(sourceOffset(markdown.indexOf("[ ]")), source.indexOf("[ ]"));
  assert.equal(sourceOffset(markdown.indexOf("photo ID")), undefined);
});

test("suggestions and threads share document order and each suggestion accepts replies", () => {
  const source = "{==opening==}{>>Question<<}\n{++new++} text {~~old~>better~~}{>>Rationale<<}";
  const marks = parseMarks(source);
  const entries = reviewEntries(source, marks);
  assert.deepEqual(entries.map((entry) => [entry.suggestion?.kind, entry.comments.length]),
    [[undefined, 1], ["add", 0], ["replace", 1]]);
  const suggestion = entries[1]!;
  const updated = appendReviewComment(source, suggestion, '{author="Reviewer">>Please clarify<<}');
  const reviewed = reviewEntries(updated, parseMarks(updated));
  assert.equal(reviewed[1]?.comments[0]?.text, "Please clarify");
  assert.equal(reviewed[1]?.comments[0]?.author, "Reviewer");
  const rendered = previewMarkdown(updated, parseMarks(updated), reviewed).markdown;
  assert.match(rendered, new RegExp(`data-t3-review-target="${suggestion.offset}" role="button" tabindex="0">new`));
  assert.match(rendered, new RegExp(`data-t3-review-target="${suggestion.offset}" role="button" tabindex="0">Comment 2`));
});

test("local replies and resolved state follow a suggestion when the source moves", () => {
  const source = 'Tools are due {author="Codex"~~within a week~>Saturday~~}{author="Codex">>A specific return day.<<}.';
  const [mark] = parseMarks(source);
  assert.ok(mark);
  const saved = {
    id: "discussion",
    quote: mark.text,
    target: sourceAnchor(source, mark.start, mark.end, "mark"),
    comments: [{ id: "comment", text: "Can we allow Monday returns?", date: "2026-12-14T21:11:00Z" }],
    resolved: true,
  };
  const updated = "# Library\n\n" + source;
  const marks = parseMarks(updated);
  const { entries } = withLocalDiscussions(updated, marks, reviewEntries(updated, marks), [saved]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.suggestion?.text, "within a week");
  assert.equal(entries[0]?.local?.resolved, true);
  assert.deepEqual(discussionComments(entries[0]!).map((message) => message.text), [
    "A specific return day.", "Can we allow Monday returns?",
  ]);
});

test("read-only selection comments highlight an intact passage and retain detached history", () => {
  const source = "The library lends tools every Saturday.";
  const quote = "lends tools";
  const offset = source.indexOf(quote);
  const thread = {
    id: "discussion", quote,
    target: sourceAnchor(source, offset, offset + quote.length, "text"),
    comments: [{ id: "comment", text: "Can visitors borrow tools?" }],
    resolved: false,
  };
  const anchored = withLocalDiscussions(source, [], [], [thread]);
  assert.equal(anchored.entries[0]?.offset, offset);
  assert.match(previewMarkdown(source, anchored.marks, anchored.entries).markdown, /data-t3-review-target="12"[^>]*>lends tools/);
  const changed = withLocalDiscussions("The library lends gardening tools every Saturday.", [], [], [thread]);
  assert.equal(changed.entries[0]?.offset, -1);
  assert.equal(changed.entries[0]?.local?.comments[0]?.text, "Can visitors borrow tools?");
});

test("writes a timestamped comment while keeping a local author optional", () => {
  const stamp = "2026-12-14T21:11:00Z";
  const [comment] = parseMarks(commentMarkup("Check the hours", "", stamp)!);
  assert.equal(comment?.author, undefined);
  assert.equal(comment?.date, stamp);
  assert.equal(comment?.text, "Check the hours");
});

test("resolving a standalone thread removes its markup and preserves the passage", () => {
  const source = 'Use {author="Reviewer"==the repair table==}{>>Where is it?<<} {>>By the door.<<}. Leave {++this proposal++} and {==this highlight==} alone.';
  const entries = reviewEntries(source, parseMarks(source));
  assert.equal(resolveCommentThread(source, entries[0]!), "Use the repair table. Leave {++this proposal++} and {==this highlight==} alone.");
  assert.equal(resolveCommentThread(source, entries[1]!), undefined);
});

test("reopening restores the exact file markup only when the original passage can be located safely", () => {
  const markup = '{==the table==}{author="Reviewer" date="2026-12-15">>Where is it?<<} {>>By the door.<<}';
  const source = "Use the table.";
  const discussion = {
    id: "resolved", quote: "the table", target: sourceAnchor(source, 4, 13, "text"),
    comments: [], resolved: true,
  };
  const moved = "Welcome.\n\n" + source;
  assert.deepEqual(restoreCommentThread(moved, [], discussion, markup), {
    offset: moved.indexOf(discussion.quote), source: "Welcome.\n\nUse " + markup + ".",
  });
  assert.equal(restoreCommentThread("Use the desk.", [], discussion, markup), undefined);
  assert.equal(restoreCommentThread(source + "\n\nMove the table.", [], discussion, markup), undefined);
  assert.equal(restoreCommentThread(source, [], discussion, markup + " other text"), undefined);
});

test("a locally resolved source thread leaves plain text and renumbers active comments", () => {
  const source = 'Use {==the repair table==}{>>Location?<<}. Try {==the wrench==}{>>Size?<<}.';
  const marks = parseMarks(source);
  const anchor = marks[0]!;
  const { marks: previewMarks, entries } = withLocalDiscussions(source, marks, reviewEntries(source, marks), [{
    id: "resolved", quote: anchor.text, target: sourceAnchor(source, anchor.start, anchor.end, "mark"), comments: [], resolved: true,
  }]);
  assert.equal(entries.filter((entry) => !isResolvedDiscussion(entry)).length, 1);
  const { markdown } = previewMarkdown(source, previewMarks, entries);
  assert.match(markdown, /^Use the repair table\./);
  assert.match(markdown, /Comment 1<\/span>/);
  assert.doesNotMatch(markdown, /Comment 2/);
});

test("multiline attributed replies round trip on one Markdown source line", () => {
  const text = "First paragraph.\n\nSecond paragraph & literal &#10;.";
  const mark = commentMarkup(text, "Aslan", "2026-12-15")!;
  assert.ok(!mark.includes("\n"));
  assert.match(mark, /encoding="entities"/);
  assert.equal(parseMarks(mark)[0]?.text, text);
  assert.equal(parseMarks("{>>Literal &#10;<<}")[0]?.text, "Literal &#10;");
});
