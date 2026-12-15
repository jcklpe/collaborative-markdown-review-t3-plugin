import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { commentMarkup, commentThreads, parseMarks, previewMarkdown, resolveSuggestion, uniquePassage } from "./criticMarkup.ts";

test("renders all marks and groups attributed replies on one source line", () => {
  const source = 'A {==span==}{author="Aslan">>First<<} {author="Agent">>Reply<<}\n{>>Other<<}\n{++new++} {--old--} {~~before~>after~~} {=+draft+=}';
  const marks = parseMarks(source);
  const threads = commentThreads(source, marks);
  assert.deepEqual(threads.map((thread) => thread.comments.length), [2, 1]);
  assert.equal(threads[0]?.anchor?.text, "span");
  assert.equal(threads[0]?.comments[1]?.author, "Agent");
  assert.match(previewMarkdown(source, marks, threads), /\*\*span\*\* \*\*\[Comment 1\]\*\*/);
  assert.match(previewMarkdown(source, marks, threads), /\*\*new\*\* ~~old~~ ~~before~~ \*\*after\*\* draft/);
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
