import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { appendReviewComment, commentMarkup, commentThreads, parseMarks, previewMarkdown, resolveSuggestion, reviewEntries, uniquePassage } from "./criticMarkup.ts";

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
  assert.match(markdown, /data-t3-review-mark="authored">draft<\/span>/);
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
  assert.deepEqual([...new Set(marks.map(({ kind }) => kind))].sort(),
    ["add", "authored", "comment", "delete", "highlight", "replace"]);
  const threads = commentThreads(sample, marks);
  assert.deepEqual(threads.map(({ comments }) => comments.length), [1, 2]);
  assert.equal(threads[1]?.anchor?.text, "a repair table");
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
