---
attention: live
---

# Markdown review to-do
See [Markdown review](markdown-review.md) for the feature and distribution boundary. This checkpoint captures scope and verification criteria.

## To do
- [ ] Trace rendered Markdown selection, workspace file writes, and citation draft and sent-message handling in the matching T3 release. Check whether file-backed citations can reuse the existing payload and navigation.
- [ ] Build a CriticMarkup parser and source-range mapping using shared fixtures for attributed suggestions, anchored threads, adjacent replies, and malformed markup. Preserve file text outside the edited marks.
- [ ] Render tracked changes and thread replies in the preview. Add explicit **Save to document** and **Add to reply** actions. Handle stale anchors and external file changes without writing over newer content.
- [ ] Verify an agent → human → agent review cycle in T3 on the same Markdown file. Send two document citations in one reply and check that each sent citation leads back to its own passage.
- [ ] Build and verify independent installation against stock T3. Document compatible releases, installation, rollback, and upstream attribution.

## Ready for human QA
- Open the standalone review build against T3 `0.1.16-nightly.20261211.6068`. Open the [sample review file](../../examples/markdown-review.md). Select a plain-text passage, verify the dialog opens without a toolbar click, add it to the chat draft, then save a separate document comment and ask an agent to append an attributed reply to that thread, then reply to it again from T3.
- Add two rendered selections to a single reply. Check the displayed quotes and file references in the draft and in the sent chat.
- Open a document containing all six marks and verify proposed edits render inline with the **Review** sidebar closed. Click an inline mark to open the sidebar, scroll to the matching card, and spotlight it. Post a reply on a proposal with no existing comments and check both the file and the chat draft. Try accepting and rejecting separate proposals.

## First implementation checkpoint
The standalone build applies a release-specific adapter to clean T3 source. It uses native file-review attachments for chat feedback and the existing T3 file-save session for document comments. Parser tests and the stock nightly production build passed. Exact passage navigation from a sent attachment and complex source-range mapping remain open. Review in T3 is the primary QA path. Compatibility with Obsidian remains useful as a secondary check. Accept and Reject now resolve the three proposal types.
