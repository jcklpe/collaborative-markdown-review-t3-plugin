---
attention: live
---

# Markdown review to-do
See [Markdown review](markdown-review.md) for the feature and distribution boundary. This checkpoint captures scope and verification criteria.

## To do
- [ ] Trace rendered Markdown selection, workspace file writes, and citation draft and sent-message handling in the matching T3 release. Check whether file-backed citations can reuse the existing payload and navigation.
- [ ] Build a CriticMarkup parser and source-range mapping using shared fixtures for attributed suggestions, anchored threads, adjacent replies, and malformed markup. Preserve file text outside the edited marks.
- [ ] Finish verification of tracked changes and thread replies in the preview. Exercise native text copying, posting to both history and chat, and removing resolved discussions. Handle stale anchors and external file changes without writing over newer content.
- [ ] Verify an agent → human → agent review cycle in T3 on the same Markdown file. Send two document citations in one reply and check that each sent citation leads back to its own passage.
- [ ] Build and verify independent installation against stock T3. Document compatible releases, installation, rollback, and upstream attribution.

## Ready for human QA
- Open the standalone review build against T3 `0.1.16-nightly.20261211.6068`. Open the [sample review file](../../examples/markdown-review.md). Select a passage and copy it, then open **Comment** and verify the popover stays beside the selection. Post a reply and check both thread history and the chat draft. Ask an agent to append a signed reply, then reply to it again from T3.
- Add two rendered selections to a single reply. Check the displayed quotes and file references in the draft and in the sent chat.
- Open a document containing the five review marks and verify proposed edits render inline with the **Review** sidebar closed. Click an inline mark to focus its card. Post a reply and reopen the preview to check persistence. Resolve a standalone thread and verify both the card and highlight disappear. Open a registered workspace’s Markdown from another thread and decide an edit in place. Use **Undo** to restore the proposal and its discussion.
- Enable **Ask for Git review checkpoints** and send a citation for a saved comment from a tracked Markdown file. Verify the agent captures the annotated version in a scoped local commit before editing. Check that a comment held only in T3’s local history carries no checkpoint request.

## First implementation checkpoint
The standalone build applies a release-specific adapter to clean T3 source. It uses native file-review attachments for chat feedback and the existing T3 file-save session for document comments. Parser tests and the stock nightly production build passed. Exact passage navigation from a sent attachment and complex source-range mapping remain open. Review in T3 is the primary QA path. Compatibility with Obsidian remains useful as a secondary check. Accept and Reject now resolve the three proposal types.
