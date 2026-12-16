import assert from "node:assert/strict";
import test from "node:test";
import { saveAndCommitReview } from "./markdownReviewAutoCommit.ts";

const checkout = { cwd: "/demo", path: "notes.md", branch: "main" };
const before = "Read {==this==}{>>Check this.<<}.";
const after = "Read this.";

test("automatic review commits wait for the exact saved file diff", async () => {
  const events: string[] = [];
  const sha = await saveAndCommitReview(before, after, {
    cleanCheckout: async () => { events.push("clean"); return checkout; },
    save: async (wait) => { assert.equal(wait, true); events.push("saved"); return true; },
    verifiedDiff: async () => { events.push("verified"); return { oldContents: before, newContents: after }; },
    commit: async (target) => { assert.equal(target, checkout); events.push("commit"); return "fake-sha"; },
  });
  assert.equal(sha, "fake-sha");
  assert.deepEqual(events, ["clean", "saved", "verified", "commit"]);
});

test("other changes, failed saves, and stale bytes leave the citation fallback", async () => {
  for (const [cleanCheckout, saved, oldContents, newContents] of [
    [async () => undefined, true, before, after],
    [async () => { throw new Error("Git unavailable"); }, true, before, after],
    [async () => checkout, false, before, after],
    [async () => checkout, true, before + " Other work.", after],
    [async () => checkout, true, before, after + " New edit."],
  ] as const) {
    let savedNormally = false;
    assert.equal(await saveAndCommitReview(before, after, {
      cleanCheckout,
      save: async () => { savedNormally = true; return saved; },
      verifiedDiff: async () => ({ oldContents, newContents }),
      commit: async () => assert.fail("Git should not commit a different revision"),
    }), undefined);
    assert.equal(savedNormally, true);
  }
});
