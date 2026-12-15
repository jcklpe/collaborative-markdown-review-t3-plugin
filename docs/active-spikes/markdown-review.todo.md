---
attention: live
---

# Markdown review to-do
See [Markdown review](markdown-review.md) for the feature and distribution boundary. This checkpoint captures scope and verification criteria.

## To do
- [ ] Trace rendered Markdown selection, workspace file writes, and citation draft and sent-message handling in the matching T3 release. Check whether file-backed citations can reuse the existing payload and navigation.
- [ ] Build a CriticMarkup parser and source-range mapping using shared fixtures for attributed suggestions, anchored threads, adjacent replies, and malformed markup. Preserve file text outside the edited marks.
- [ ] Render tracked changes and thread replies in the preview. Add explicit **Save to document** and **Add to reply** actions. Handle stale anchors and external file changes without writing over newer content.
- [ ] Verify an Obsidian → T3 → Obsidian round trip on the same Markdown file. Send two document citations in one reply and check that each sent citation leads back to its own passage.
- [ ] Build and verify independent installation against stock T3. Document compatible releases, installation, rollback, and upstream attribution.

## Ready for human QA
- Open the standalone review build against T3 `0.1.16-nightly.20261211.6068`. Select a plain-text passage, save a comment, and confirm that Obsidian opens the same thread and can append a reply that reappears in T3.
- Add two rendered selections to a single reply. Check the displayed quotes and file references in the draft and in the sent chat.
- Open an existing document containing all six marks and check the review preview side by side with Obsidian.

## First implementation checkpoint
The standalone build applies a release-specific adapter to clean T3 source. It uses native file-review attachments for chat feedback and the existing T3 file-save session for document comments. Parser tests and the stock nightly production build passed. Exact passage navigation from a sent attachment, complex source-range mapping, and accept/reject controls remain open.
