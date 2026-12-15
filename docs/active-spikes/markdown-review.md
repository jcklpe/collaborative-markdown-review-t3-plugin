---
attention: live
---

# Markdown review
Let readers select a passage in T3's rendered Markdown preview, comment on it, and attach the passage and comment to a chat reply using the existing citation interaction. Render the Obsidian Track Changes dialect of CriticMarkup in the same preview so readers can see proposed edits and threaded comments in context.

## Document and chat behavior
- **Save to document** writes an attributed CriticMarkup comment or thread reply into the existing Markdown file. Keep the same file as the review record so changes made in Obsidian and T3 are visible in both.
- **Add to reply** attaches a selected passage, a new comment, or an existing document comment or thread to the chat draft. Keep the quote, file reference, and source range where available. Support several independent citations in a single reply. From a sent citation, reopen the file and return to the passage when its anchor can still be resolved.
- Render insertions, deletions, replacements, highlights, and anchored comment threads. Check the attributed marks, adjacent replies, and suggestion rationales against the [Obsidian Track Changes dialect](https://github.com/philphilphil/obsidian-track-changes/blob/main/docs/SKILL.md). Review accept/reject behavior after rendering and thread round-tripping work.

## Distribution boundary
People should be able to install markdown-editing-t3-plugin on a compatible T3 release without installing this personal frontend, Fleet, the usage rings, or the personal theme. This repository owns the review implementation, T3 adapter, fixtures, and build and install instructions for a stock T3 release. Personal frontend bundles can consume a pinned revision as a Git submodule.

Keep CriticMarkup parsing, source ranges, and thread behavior independent of T3-specific rendering and composer bindings. Start by checking which citation and file-write interfaces the installed release exposes. Prefer reusing T3's existing components and message format where they support document targets. Preserve a readable quote and comment in agent-visible messages if a document citation needs its own UI representation.

Implementation and release compatibility are open. The consuming frontend owns its submodule pin and combined-build verification.
