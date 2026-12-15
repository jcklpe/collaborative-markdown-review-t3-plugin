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
