---
attention: live
---

# Markdown review
Let readers select a passage in T3's rendered Markdown preview, comment on it, and attach the passage and comment to a chat reply using the existing citation interaction. Render the Obsidian Track Changes dialect of CriticMarkup in the same preview so readers can see proposed edits and threaded comments in context.

## Document and chat behavior
- Selecting text shows a **Comment** action beside the selection and preserves native copying. The action opens a nonmodal editor anchored to the passage.
- **Post comment** records the reply and adds a citation to the chat draft with its quote, file reference and available range. Use attributed CriticMarkup for writable anchors and device-local T3 history for read-only previews or selections that cannot be written safely. Support several independent citations in a single reply. From a sent citation, reopen the file and return to the passage when its anchor can still be resolved.
- Render insertions, deletions, replacements, highlights, and anchored comment threads. Check the attributed marks, adjacent replies, and suggestion rationales against the [Obsidian Track Changes dialect](https://github.com/philphilphil/obsidian-track-changes/blob/main/docs/SKILL.md). Accept and Reject resolve suggestions from the T3 preview.

## Distribution boundary
People should be able to install Collaborative Markdown Review on a compatible T3 release without installing this personal frontend, Fleet, the usage rings, or the personal theme. This repository owns the review implementation, T3 adapter, fixtures, and build and install instructions for a stock T3 release. Personal frontend bundles can consume a pinned revision as a Git submodule.

Keep CriticMarkup parsing, source ranges, and thread behavior independent of T3-specific rendering and composer bindings. Start by checking which citation and file-write interfaces the installed release exposes. Prefer reusing T3's existing components and message format where they support document targets. Preserve a readable quote and comment in agent-visible messages if a document citation needs its own UI representation.

Implementation and release compatibility are open. The consuming frontend owns its submodule pin and combined-build verification.
