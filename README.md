# Collaborative Markdown review for T3 Code
<img src="docs/media/markdown-review-brandmark.png" alt="Markdown Review brandmark" width="220">

Read a Markdown draft, discuss individual passages with your agent, and decide suggested edits without leaving T3 Code. When you post a comment, T3 adds the passage and your reply to the chat draft so the agent knows exactly what you mean.

https://github.com/user-attachments/assets/337083b6-bae9-4fe2-a6d7-0f386d8239c3

## Review a document
1. Open a Markdown file in T3’s rendered preview. Click a suggested edit or highlighted passage to see its thread in the **Review** sidebar.
2. Select a new passage and choose **Comment**. **Post comment** adds it to the discussion and creates a citation in your chat draft.
3. Choose **Accept** or **Reject** to apply a suggestion to the original file. **Resolve discussion** clears a standalone thread. **Undo** reverses the most recent review action while the preview is open.

Set your signature under **Settings → General → Markdown review**. Single-line comments with a writable source anchor are stored in the Markdown so both people and agents can read them. Read-only previews and selections that cannot be written safely use local T3 history.

## Keep a Git checkpoint
Turn on **Ask for Git review checkpoints** in the same settings section. When you send a citation for a comment saved in the file, T3 includes a short, self-contained request for a local, one-file Git commit. Send it while the annotation is still in the draft. The agent checks that the cited markup is on disk, follows the repository’s rules, and reports the commit SHA or why it skipped the checkpoint. T3 sends one request per file in a message.

## Add Markdown review to your T3 frontend
Keep Markdown review as a Git submodule of your custom frontend so it stays pinned and can be updated separately. The plugin applies a source patch before the web build. T3 loads the finished frontend through **View → Use Custom Frontend…**.

From the root of your custom frontend repository, add the plugin under `vendor/`. Commit the submodule pointer and `.gitmodules` in the frontend repository.

```sh
git submodule add https://github.com/jcklpe/markdown-editing-t3-plugin.git vendor/markdown-editing-t3-plugin
```

Have your build script initialize the submodule with `git submodule update --init --recursive`, then call the plugin on a fresh T3 source checkout after applying your frontend’s own patches and before building the web app. Use the exact release shown in **About T3 Code**, including the nightly suffix if applicable.

```sh
bash vendor/markdown-editing-t3-plugin/apply.sh /path/to/t3-source
```

If you’re asking an agent to integrate the plugin, point it at your custom frontend repository and ask it to add the submodule, wire `apply.sh` into your existing build, and verify the build against your installed T3 version.

For a quick trial with stock T3, run `bash vendor/markdown-editing-t3-plugin/build.sh 0.1.16-nightly.20261211.6068` with Git and [Vite+](https://viteplus.dev) installed. Replace the example version with your installed version and select the output folder under **View → Use Custom Frontend…**. **View → Restore Bundled Frontend** switches back.

Try the [sample Markdown](examples/markdown-review.md). Open it from a registered local T3 workspace to try accepting and rejecting edits in place.

## Working with agents
The preview reads attributed [CriticMarkup in the Obsidian Track Changes dialect](https://github.com/philphilphil/obsidian-track-changes). Agents can propose edits or reply by editing the same Markdown file. Use the actual provider and model in the author field and put replies directly after the preceding mark on the same source line. For example, `{author="Codex · GPT-6.2">>Use a specific return day.<<}` adds a signed reply.

See [project work](TODO.md). Run the parser tests with Node.js 22.18 or later.

```sh
node --experimental-strip-types --test src/*.test.ts
```
