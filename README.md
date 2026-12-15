# markdown-editing-t3-plugin
An independently installable T3 frontend extension for rendered Markdown review, CriticMarkup threads, and document citations. See [project work](TODO.md).

## Preview build
Requires Git and [Vite+](https://viteplus.dev). Build from the exact release installed in your T3 Code desktop app, including the nightly suffix if applicable.

```sh
bash build.sh 0.1.16-nightly.20261211.6068
```

The command prints a generated frontend folder. In T3 Code, choose **View → Use Custom Frontend…** and select that folder. **View → Restore Bundled Frontend** rolls back. This build starts from stock T3 and has no Fleet or usage-ring dependency. A combining frontend can invoke `bash apply.sh /path/to/t3-source` before its normal web build.

The rendered Markdown preview shows insertions, deletions, replacements, and highlights inline. Numbered markers show where comments are attached. The **Review** button opens a resizable sidebar with comments and suggested edits in document order. Click an inline edit or highlighted comment to open and focus its discussion. Select a passage to open the comment dialog and attach feedback to the T3 composer or save an attributed comment to the file. File-review attachments carry the path, selected text, and range when available.

Document writes currently require a single-line comment and an unambiguous, plain-text source selection. Existing thread replies are appended to the same source line. **Accept** and **Reject** resolve suggestions and remove their attached rationale thread. Direct navigation from a sent attachment to the exact passage remains open.

Run the parser tests with Node.js 22.18 or later:

```sh
node --experimental-strip-types --test src/criticMarkup.test.ts
```

## Reviewing with an agent in T3
Ask the agent to edit the Markdown file using attributed CriticMarkup. For example, `{author="Agent"~~existing wording~>proposed wording~~}` adds a proposal. To reply to an existing discussion, append `{author="Agent">>Reply text<<}` immediately after the last comment on the same source line. T3 displays the reply in the thread when it reads the updated file. Use **Post comment** in a discussion to save your reply and attach the updated thread to the chat draft. Previews outside the current workspace are read-only and offer **Add comment to chat**. Acceptance and rejection apply the correct text and remove the proposal's attached rationale and replies, matching the review dialect. Keep discussions that should outlive a decision in a separate anchored thread.

To try the review flow, open [the sample Markdown](examples/markdown-review.md) in T3's rendered file preview. Select text to open the comment dialog, then choose **Add comment** (or press Cmd/Ctrl+Enter) to attach it to the chat draft. Open the **Review** sidebar to see suggestion controls and the reply thread.
