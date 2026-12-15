# markdown-editing-t3-plugin
A planned independently installable T3 frontend extension for rendered Markdown review, CriticMarkup threads, and document citations. See [project work](TODO.md).

## Preview build
Requires Git and [Vite+](https://viteplus.dev). Build from the exact release installed in your T3 Code desktop app, including the nightly suffix if applicable.

```sh
bash build.sh 0.1.16-nightly.20261211.6068
```

The command prints a generated frontend folder. In T3 Code, choose **View → Use Custom Frontend…** and select that folder. **View → Restore Bundled Frontend** rolls back. This build starts from stock T3 and has no Fleet or usage-ring dependency. A combining frontend can invoke `bash apply.sh /path/to/t3-source` before its normal web build.

Open a Markdown file in the rendered preview and enable **Review mode**. Use **Comment on selection** to queue feedback in the T3 composer or write an attributed comment into the file. Existing threads appear below the preview and support replies and attaching the entire thread to the composer. The standard T3 file-review attachment carries the path, selected text, and range when available.

Document writes currently require a single-line comment and an unambiguous, plain-text source selection. Existing thread replies are appended to the same source line. Review mode uses simple Markdown styling for suggestion marks and keeps task checkboxes display-only. Accept/reject controls and direct navigation from a sent attachment to the exact passage are still open.

Run the parser tests with Node.js 22.18 or later:

```sh
node --experimental-strip-types --test src/criticMarkup.test.ts
```
