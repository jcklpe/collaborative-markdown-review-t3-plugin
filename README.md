# <img src="docs/media/markdown-review-brandmark.png" alt="Collaborative Markdown Review brandmark" width="220"> Collaborative Markdown Review

Collaborative Markdown Review is a plugin for custom T3 Code frontends that adds passage comments and suggested edits to the Markdown preview. When you post a comment, T3 adds the passage and your reply to the chat draft so the agent knows exactly what you mean.

[![Demo of accepting and rejecting suggestions and attaching a comment to chat](docs/media/markdown-review-demo.webp)](docs/media/markdown-review-demo.mp4?raw=1)

## Review a document
1. Open a Markdown file in T3’s rendered preview. Click a suggested edit or a highlighted passage to open its thread in the **Review** sidebar.

   ![A selected suggestion and its review card](docs/media/review-step-open.png)

2. Select a passage or drag across a single image, choose **Comment**, and post your reply. T3 adds a citation to the chat draft. Use the pencil on the draft citation to edit what you’ll send in chat. Click the quoted passage to find it in the file.

   ![The comment box anchored to the selected passage](docs/media/review-step-comment.png)

3. Choose **Accept** or **Reject** to apply a suggested edit and attach the decision to the chat draft. Use **Resolve discussion** for a standalone thread or **Undo** to reverse the most recent review action.

   ![The Reject button on a suggestion card](docs/media/review-step-decide.png)

Set your signature under **Settings → General → Collaborative Markdown Review**. T3 writes comments as [CriticMarkup](https://github.com/CriticMarkup/CriticMarkup-toolkit#the-basic-syntax) when it can mark the passage without changing the Markdown around it. Line breaks in replies are encoded inside the inline mark. Image comments, ambiguous quotes, and read-only files use local T3 storage.

## Review history
Click a discussion title to jump to its passage. The **Resolved** tab highlights linked passages while it is open. A discussion can reopen once it has a matching passage. Reopening restores the original CriticMarkup when the file is writable and the passage matches safely. Image comments live in this T3 profile.

By default, a discussion whose passage disappears moves to **Resolved** with its original quote and replies preserved. If the anchor can be located again, the discussion returns to **Open**. Turn off **Archive discussions when their passage disappears** under **Settings → General → Collaborative Markdown Review** to keep these discussions in **Open**. Automatic archiving changes the local review view. It can happen without any change to a tracked file.

With **Git tracked changes** enabled, posting, resolving, or reopening a file-backed discussion adds a citation describing the change. Sending that citation asks the agent to record the change in a local, file-scoped commit. A resolve followed by a reopen can leave no working-tree diff if both happen before a checkpoint. The agent reports the commit SHA or explains why it skipped the checkpoint. The toggle works independently of the **Resolved** tab.

To commit Resolve and Reopen automatically, opt in under **Settings → General → Collaborative Markdown Review**. T3 checks that the local Git checkout starts clean, waits for the file save, and verifies that the only change is the expected Markdown edit. If it sees other changes or Git cannot commit, it keeps the citation in the chat draft. Undo after an automatic commit edits the file normally and leaves the commit in history.

## Add the Collaborative Markdown Review plugin to your T3 frontend
Open your custom frontend repository and copy this prompt into your agent:

```text
Add Collaborative Markdown Review to this T3 custom frontend. Add the plugin at https://github.com/jcklpe/collaborative-markdown-review-t3-plugin.git as a Git submodule under plugins/collaborative-markdown-review-t3-plugin. Initialize the submodule for fresh checkouts and pin its commit in this repository.

Wire the submodule's apply.sh into the existing build. Run it against fresh T3 source after the frontend's own patches and before compiling the web frontend. Use the exact version from About T3 Code, including any nightly suffix.

Build the combined frontend and tell me which output folder to select under View → Use Custom Frontend.
```

For a quick trial with stock T3, run the submodule’s `build.sh` with your installed T3 version. It requires Git and [Vite+](https://viteplus.dev). Select the output folder under **View → Use Custom Frontend…**. **View → Restore Bundled Frontend** switches back.

Try the [sample Markdown](examples/markdown-review.md). Open it from a registered local T3 workspace to try accepting and rejecting edits in place.

## What your agent sees
A citation gives the agent the selected passage and its discussion. The preview reads [CriticMarkup](https://github.com/CriticMarkup/CriticMarkup-toolkit#the-basic-syntax) with the author attributes from [Obsidian Track Changes](https://github.com/philphilphil/obsidian-track-changes). Agents can propose edits or reply by editing the same Markdown file. Use the actual provider and model in the author field and put replies directly after the preceding mark on the same source line. For example, `{author="Codex · GPT-6.2">>Use a specific return day.<<}` adds a signed reply.

## Development
See [project work](TODO.md). Run the parser tests with Node.js 22.18 or later.

```sh
node --experimental-strip-types --test src/*.test.ts
```
