import type { SourceAnchor } from "./criticMarkup";
import { renderedReviewAnchor, renderedReviewImage } from "./markdownReviewRenderedSelection";
import { MessageSquareIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  isSelectionRectVisible,
  observeSelectionActions,
  resolveSelectionToolbarMaxWidth,
  resolveSelectionToolbarPosition,
} from "~/lib/selectionActions";
import { Button } from "../ui/button";
import { usePortalContainer } from "../ui/portal-container";

const highlightName = "t3-markdown-comment";

type ReviewSelection = { quote: string; range: Range; target?: number; renderedAnchor: SourceAnchor };

export function reviewTarget(node: Node | null) {
  const element = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement;
  const control = element?.closest<HTMLElement>("[data-t3-review-target]");
  return control ? Number(control.dataset.t3ReviewTarget) : undefined;
}

function captureSelection(surface: HTMLElement): ReviewSelection | undefined {
  const selection = surface.ownerDocument.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  if (!surface.contains(range.commonAncestorContainer)) return;
  const quote = range.toString().trim();
  const bounds = surface.getBoundingClientRect();
  if (!quote) {
    const images = Array.from(surface.querySelectorAll<HTMLImageElement>("img")).filter((image) => range.intersectsNode(image));
    const image = images.length === 1 ? images[0] : undefined;
    if (!image || !isSelectionRectVisible(image.getBoundingClientRect(), [bounds])) return;
    const label = image.alt.trim() || "Image";
    const renderedAnchor: SourceAnchor = { kind: "image", text: label, before: image.getAttribute("src") ?? "", after: "" };
    if (renderedReviewImage(surface, renderedAnchor) !== image) return;
    const imageRange = surface.ownerDocument.createRange();
    imageRange.selectNode(image);
    const target = reviewTarget(image);
    return { quote: label, range: imageRange, renderedAnchor, ...(target !== undefined ? { target } : {}) };
  }
  if (!isSelectionRectVisible(range.getBoundingClientRect(), [bounds])) return;
  const first = reviewTarget(range.startContainer);
  const last = reviewTarget(range.endContainer);
  return {
    quote,
    range: range.cloneRange(),
    renderedAnchor: renderedReviewAnchor(surface, range, quote),
    ...(first !== undefined && first === last ? { target: first } : {}),
  };
}

export function MarkdownReviewSelection({
  surface,
  source,
  onPost,
}: {
  surface: HTMLElement | null;
  source: string;
  onPost: (input: {
    quote: string;
    target?: number;
    renderedAnchor: SourceAnchor;
    source: string;
    text: string;
  }) => string | undefined;
}) {
  const portal = usePortalContainer();
  const [selection, setSelection] = useState<ReviewSelection>();
  const [editing, setEditing] = useState<ReviewSelection & { source: string }>();
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const toolbar = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!surface || editing) return;
    const document = surface.ownerDocument;
    const update = () => setSelection(captureSelection(surface));
    const actions = observeSelectionActions({
      element: surface,
      getActionElement: () => toolbar.current,
      immediateMultiClick: true,
      restoreAfterScroll: true,
      selectableAction: (element) => element.matches("[data-t3-review-target]"),
      onSelection: update,
      onDismiss: () => setSelection(undefined),
    });
    const focusAction = (event: KeyboardEvent) => {
      if (
        event.key !== "Tab" ||
        event.shiftKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing ||
        event.defaultPrevented ||
        toolbar.current?.contains(event.target as Node)
      )
        return;
      const button = toolbar.current?.querySelector("button");
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      button.focus({ preventScroll: true });
    };
    document.addEventListener("selectionchange", actions.selectionChanged);
    document.addEventListener("keydown", focusAction, true);
    return () => {
      document.removeEventListener("selectionchange", actions.selectionChanged);
      document.removeEventListener("keydown", focusAction, true);
      actions.dispose();
    };
  }, [surface, editing]);

  useLayoutEffect(() => {
    const view = surface?.ownerDocument.defaultView;
    const layer = editing ? composer.current : toolbar.current;
    const range = (editing ?? selection)?.range;
    if (!surface || !view || !layer || !range) return;
    const position = () => {
      const viewport = { width: view.innerWidth, height: view.innerHeight };
      const bounds = editing
        ? { left: 0, top: 0, right: viewport.width, bottom: viewport.height }
        : surface.getBoundingClientRect();
      const selection = range.getBoundingClientRect();
      const anchorLeft =
        Array.from(range.getClientRects()).find((rect) => isSelectionRectVisible(rect, [bounds]))
          ?.left ?? selection.left;
      layer.style.maxWidth = `${resolveSelectionToolbarMaxWidth({ bounds, viewport })}px`;
      const { x, y } = resolveSelectionToolbarPosition({
        bounds,
        viewport,
        selection,
        anchorLeft,
        size: { width: layer.offsetWidth, height: layer.offsetHeight },
      });
      layer.style.left = `${x}px`;
      layer.style.top = `${y}px`;
    };
    position();
    if (!editing) return;
    view.addEventListener("scroll", position, true);
    view.addEventListener("resize", position);
    return () => {
      view.removeEventListener("scroll", position, true);
      view.removeEventListener("resize", position);
    };
  });

  useLayoutEffect(() => {
    if (!editing) return;
    input.current?.focus({ preventScroll: true });
    const view = surface?.ownerDocument.defaultView as typeof window | null | undefined;
    const registry = view?.CSS.highlights;
    if (!registry || !view?.Highlight) return;
    const highlight = registry.get(highlightName) ?? new view.Highlight();
    highlight.add(editing.range);
    registry.set(highlightName, highlight);
    return () => {
      highlight.delete(editing.range);
      if (!highlight.size && registry.get(highlightName) === highlight)
        registry.delete(highlightName);
    };
  }, [editing, surface]);

  if (!surface || (!selection && !editing)) return null;
  const close = () => {
    setEditing(undefined);
    setSelection(undefined);
    setText("");
    setError(undefined);
  };

  return createPortal(
    editing ? (
      <form
        ref={composer}
        role="dialog"
        aria-label="Comment on selection"
        className="fixed z-50 w-80 rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-lg"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const failure = onPost({ ...editing, text: text.trim() });
          if (failure) setError(failure);
          else close();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            close();
          }
        }}
      >
        <textarea
          ref={input}
          aria-label="Comment"
          placeholder="Add a comment…"
          className="field-sizing-content block max-h-40 min-h-16 w-full resize-none bg-transparent px-1 py-1.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
          rows={2}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(undefined);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.altKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        {error && (
          <p role="status" className="px-1 text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button size="xs" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button size="xs" type="submit" disabled={!text.trim()}>
            Post comment
          </Button>
        </div>
      </form>
    ) : (
      <div
        ref={toolbar}
        role="toolbar"
        aria-label="Selection actions"
        className="fixed z-50 flex flex-wrap rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        onPointerDown={(event) => event.preventDefault()}
      >
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (!selection) return;
            setEditing({ ...selection, source });
            setSelection(undefined);
            surface.ownerDocument.getSelection()?.removeAllRanges();
          }}
        >
          <MessageSquareIcon aria-hidden="true" />
          Comment
        </Button>
      </div>
    ),
    portal ?? surface.ownerDocument.body,
  );
}
