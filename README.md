# Collaborative Markdown Review for T3 Code
<img src="docs/media/markdown-review-brandmark.png" alt="Collaborative Markdown Review brandmark" width="220">

Read a Markdown draft, discuss individual passages with your agent, and decide suggested edits without leaving T3 Code. When you post a comment, T3 adds the passage and your reply to the chat draft so the agent knows exactly what you mean.

https://github.com/user-attachments/assets/337083b6-bae9-4fe2-a6d7-0f386d8239c3

## Review a document
1. Open a Markdown file in T3’s rendered preview. Click a suggested edit or highlighted passage to see its thread in the **Review** sidebar.
2. Select a new passage and choose **Comment**. **Post comment** adds it to the discussion and creates a citation in your chat draft.
3. Choose **Accept** or **Reject** to apply a suggestion to the original file. **Resolve discussion** clears a standalone thread. **Undo** reverses the most recent review action while the preview is open.

Set your signature under **Settings → General → Collaborative Markdown Review**. Single-line comments with a writable source anchor are stored in the Markdown so both people and agents can read them. Read-only previews and selections that cannot be written safely use local T3 history.

## Review history and Git checkpoints
T3 stores comments with a writable source anchor as CriticMarkup in the Markdown file. For read-only files or quotes without a safe source anchor, T3 keeps the discussion on this device for that file path. Sending a citation also puts a snapshot of the quote and replies in chat. Local review history stays on the device.

Turn on **Git review checkpoints** at the top of the **Review** sidebar. This device preference applies when you send a citation for a comment saved in a file. T3 asks the agent to verify the annotation and make a local commit of that tracked file before editing. It sends one request per file in a message. The agent reports the commit SHA or why it skipped the checkpoint. Send the citation before accepting, rejecting, or otherwise removing markup you want in the checkpoint.

## Add the Collaborative Markdown Review plugin to your T3 frontend
Open your custom frontend repository and copy this prompt into your agent:

```text
Add Collaborative Markdown Review to this T3 custom frontend. Vendor https://github.com/jcklpe/markdown-editing-t3-plugin.git as a Git submodule under vendor/markdown-editing-t3-plugin. Initialize the submodule for fresh checkouts and pin its commit in this repository.

Wire the submodule's apply.sh into the existing build. Run it against fresh T3 source after the frontend's own patches and before compiling the web frontend. Use the exact version from About T3 Code, including any nightly suffix.

Build the combined frontend and tell me which output folder to select under View → Use Custom Frontend.
```

For a quick trial with stock T3, run the submodule’s `build.sh` with your installed T3 version. It requires Git and [Vite+](https://viteplus.dev). Select the output folder under **View → Use Custom Frontend…**. **View → Restore Bundled Frontend** switches back.

Try the [sample Markdown](examples/markdown-review.md). Open it from a registered local T3 workspace to try accepting and rejecting edits in place.

## Working with agents
The preview reads attributed [CriticMarkup in the Obsidian Track Changes dialect](https://github.com/philphilphil/obsidian-track-changes). Agents can propose edits or reply by editing the same Markdown file. Use the actual provider and model in the author field and put replies directly after the preceding mark on the same source line. For example, `{author="Codex · GPT-6.2">>Use a specific return day.<<}` adds a signed reply.

See [project work](TODO.md). Run the parser tests with Node.js 22.18 or later.

```sh
node --experimental-strip-types --test src/*.test.ts
```
