# Markdown review for T3 Code
Read a Markdown draft, discuss individual passages with your agent, and decide suggested edits without leaving T3 Code. When you post a comment, T3 adds the passage and your reply to the chat draft so the agent knows exactly what you mean.

![A suggested edit and its discussion beside the rendered Markdown](docs/media/review-a-suggestion.png)

<details>
<summary>Watch the 19-second walkthrough</summary>

![The reviewer accepts one edit, rejects another, and posts a comment that becomes a citation in the chat draft.](docs/media/markdown-review-demo.webp)

[Download the full-quality MP4](docs/media/markdown-review-demo.mp4)

</details>

## Review a document
1. Open a Markdown file in T3’s rendered preview. Click a suggested edit or highlighted passage to see its thread in the **Review** sidebar.
2. Select a new passage and choose **Comment**. **Post comment** adds it to the discussion and creates a citation in your chat draft.
3. Choose **Accept** or **Reject** to apply a suggestion to the original file. **Resolve discussion** clears a standalone thread. **Undo** reverses the most recent review action while the preview is open.

![A posted comment in the sidebar and its citation in the chat draft](docs/media/comment-and-citation.png)

Set your signature under **Settings → General → Markdown review**. Single-line comments with a writable source anchor are stored in the Markdown so both people and agents can read them. Read-only previews and selections that cannot be written safely use local T3 history.

## Keep a Git checkpoint
Turn on **Ask for Git review checkpoints** in the same settings section. When you send a citation for a comment saved in the file, T3 includes a short, self-contained request for a local, one-file Git commit. Send it while the annotation is still in the draft. The agent checks that the cited markup is on disk, follows the repository’s rules, and reports the commit SHA or why it skipped the checkpoint. T3 sends one request per file in a message.

## Install
Requires Git and [Vite+](https://viteplus.dev). Build from the exact release shown in **About T3 Code**, including the nightly suffix if applicable.

```sh
bash build.sh 0.1.16-nightly.20261211.6068
```

In T3 Code, choose **View → Use Custom Frontend…** and select the folder printed by the build. **View → Restore Bundled Frontend** switches back. To combine Markdown review with another custom frontend, run `bash apply.sh /path/to/t3-source` before building that frontend.

Try the [sample Markdown](examples/markdown-review.md). Open it from a registered local T3 workspace to try accepting and rejecting edits in place.

## Working with agents
The preview reads attributed [CriticMarkup in the Obsidian Track Changes dialect](https://github.com/philphilphil/obsidian-track-changes). Agents can propose edits or reply by editing the same Markdown file. Use the actual provider and model in the author field and put replies directly after the preceding mark on the same source line. For example, `{author="Codex · GPT-6.2">>Use a specific return day.<<}` adds a signed reply.

See [project work](TODO.md). Run the parser tests with Node.js 22.18 or later.

```sh
node --experimental-strip-types --test src/criticMarkup.test.ts
```
