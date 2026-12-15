import type { SourceAnchor } from "./criticMarkup";

export function renderedReviewImage(root: HTMLElement, anchor: SourceAnchor): HTMLImageElement | undefined {
  const matches = Array.from(root.querySelectorAll<HTMLImageElement>("img")).filter(
    (image) => (image.alt.trim() || "Image") === anchor.text && (image.getAttribute("src") ?? "") === anchor.before,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function renderedReviewAnchor(root: HTMLElement, selection: Range, quote: string): SourceAnchor {
  const before = root.ownerDocument.createRange();
  before.selectNodeContents(root);
  before.setEnd(selection.startContainer, selection.startOffset);
  const after = root.ownerDocument.createRange();
  after.selectNodeContents(root);
  after.setStart(selection.endContainer, selection.endOffset);
  return {
    kind: "rendered",
    text: quote,
    before: before.toString().slice(-32),
    after: after.toString().slice(0, 32),
  };
}

function normalizedText(value: string): { text: string; positions: number[] } {
  let text = "";
  const positions: number[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const character = value[i]!;
    if (/\s/u.test(character)) {
      if (text.endsWith(" ")) continue;
      text += " ";
    } else {
      text += character;
    }
    positions.push(i);
  }
  return { text, positions };
}

function locate(text: string, quote: string, anchor?: SourceAnchor, matchContext = false) {
  const start = text.indexOf(quote);
  if (start < 0) return undefined;
  if (!matchContext && text.indexOf(quote, start + 1) < 0) return start;
  if (anchor?.kind !== "rendered") return undefined;

  const before = normalizedText(anchor.before).text;
  const after = normalizedText(anchor.after).text;
  const context = before + quote + after;
  const position = text.indexOf(context);
  return position >= 0 && text.indexOf(context, position + 1) < 0
    ? position + before.length
    : undefined;
}

export function renderedReviewLocation(text: string, quote: string, anchor?: SourceAnchor, matchContext = false): "linked" | "missing" | "ambiguous" {
  const content = normalizedText(text.replaceAll("\0", " ")).text;
  const passage = normalizedText(quote).text.trim();
  if (!passage || !content.includes(passage)) return "missing";
  return locate(content, passage, anchor, matchContext) === undefined ? "ambiguous" : "linked";
}

export function renderedReviewRanges(
  root: HTMLElement,
  entries: readonly { offset: number; quote: string; target?: SourceAnchor; matchContext?: boolean }[],
): Map<number, Range> {
  const document = root.ownerDocument;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; offset: number }[] = [];
  let content = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (!text.data || text.parentElement?.closest("[data-t3-review-mark='comment'], [hidden], script, style"))
      continue;
    nodes.push({ node: text, offset: content.length });
    content += text.data;
  }
  const raw = normalizedText(content);
  const ranges = new Map<number, Range>();
  for (const entry of entries) {
    if (entry.target?.kind === "image") continue;
    const quote = normalizedText(entry.quote).text.trim();
    if (!quote) continue;
    const offset = locate(raw.text, quote, entry.target, entry.matchContext);
    if (offset === undefined) continue;
    const start = raw.positions[offset]!;
    const end = raw.positions[offset + quote.length - 1]! + 1;
    const first = nodes.find(({ node, offset }) => start >= offset && start < offset + node.length);
    const last = nodes.find(({ node, offset }) => end > offset && end <= offset + node.length);
    if (!first || !last) continue;
    const range = document.createRange();
    range.setStart(first.node, start - first.offset);
    range.setEnd(last.node, end - last.offset);
    ranges.set(entry.offset, range);
  }
  return ranges;
}
