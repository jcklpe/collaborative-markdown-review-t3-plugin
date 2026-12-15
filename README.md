# markdown-editing-t3-plugin
An independently installable T3 frontend extension for rendered Markdown review, CriticMarkup threads, and document citations. See [project work](TODO.md).

## Preview build
Requires Git and [Vite+](https://viteplus.dev). Build from the exact release installed in your T3 Code desktop app, including the nightly suffix if applicable.

```sh
bash build.sh 0.1.16-nightly.20261211.6068
```

The command prints a generated frontend folder. In T3 Code, choose **View → Use Custom Frontend…** and select that folder. **View → Restore Bundled Frontend** rolls back. This build starts from stock T3 and has no Fleet or usage-ring dependency. A combining frontend can invoke `bash apply.sh /path/to/t3-source` before its normal web build.

The rendered Markdown preview shows insertions, deletions, replacements, and highlights inline. Numbered markers show where comments are attached. The **Review** button opens a resizable sidebar with comments and suggested edits in document order. Click an inline edit or highlighted comment to focus its discussion. Select a passage and click **Comment** in the selection toolbar to open the composer beside the text. **Post comment** adds a reply to the review history and queues a citation in the chat draft with the selected text, file and available source range.

A single-line comment on a known anchor in an editable preview is written as CriticMarkup. Replies are appended to the same source line. Read-only previews and comments without a writable anchor use T3’s local review history on that device. Set your signature in **Settings → General → Markdown review**. **Resolve discussion** removes the thread and its highlight from review while keeping the passage. For a read-only file, T3 hides the thread on this device.

**Accept**, **Reject**, and **Resolve discussion** act immediately. Use **Undo** in the preview header to reverse the most recent review action while that preview is open. A decision saves into the original Markdown, including when the preview was opened from a different thread and the file belongs to a registered local T3 workspace. The resulting Markdown contains the chosen wording with the suggestion and its attached CriticMarkup thread removed. Direct navigation from a sent attachment to the exact passage remains open.

Run the parser tests with Node.js 22.18 or later:

```sh
node --experimental-strip-types --test src/criticMarkup.test.ts
```

## Reviewing with an agent in T3
Sign agent suggestions and replies in the `author` attribute with the actual provider and model. For example, `{author="Codex · GPT-6.2"~~existing wording~>proposed wording~~}` adds a proposal. Append a reply such as `{author="Codex · GPT-6.2">>Reply text<<}` immediately after the last comment on the same source line. T3 reads the author from the file and uses the name to display a robot avatar for known agents. A justification with the same author as its suggestion appears under the same byline. Review citations remind the receiving agent how to sign its marks.

In **Settings → General → Markdown review**, turn on **Ask for Git review checkpoints** to send a checkpoint request with comments saved into the Markdown file. Send the citation while the review markup is still in the document. The agent checks the file and repository rules, makes a local commit scoped to that tracked document when eligible, and reports the result. Citations for comments held only in T3’s local history carry no checkpoint request.

Open [the sample Markdown](examples/markdown-review.md) in T3's rendered file preview. Select text to try the toolbar, click an existing mark to open its sidebar discussion, and use **Post comment** to see the reply and citation. Register this repository as a local T3 workspace to try **Accept** or **Reject** on the sample. Legacy `=+…+=` markup displays as plain prose.
