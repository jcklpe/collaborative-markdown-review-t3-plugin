import type { ScopedThreadRef } from "@t3tools/contracts";
import { resolvePathLinkTarget } from "@t3tools/shared/fileLinks";
import { useSyncExternalStore } from "react";
import type { SourceAnchor } from "./criticMarkup";

export type MarkdownReviewTarget = { target?: SourceAnchor; offset?: number; matchContext?: boolean };
export type MarkdownReviewReveal = MarkdownReviewTarget & { key: string; quote: string };

let pending: MarkdownReviewReveal | null = null;
const subscribers = new Set<() => void>();

function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}

export function markdownReviewRevealKey(thread: ScopedThreadRef, path: string, cwd: string): string {
  return JSON.stringify([thread.environmentId, thread.threadId, resolvePathLinkTarget(path, cwd)]);
}

export function requestMarkdownReviewReveal(thread: ScopedThreadRef, path: string, cwd: string, quote: string, target?: MarkdownReviewTarget) {
  pending = { key: markdownReviewRevealKey(thread, path, cwd), quote, ...target };
  const request = pending;
  for (const listener of subscribers) listener();
  window.setTimeout(() => finishMarkdownReviewReveal(request), 8_000);
}

export function finishMarkdownReviewReveal(request: MarkdownReviewReveal) {
  if (pending !== request) return;
  pending = null;
  for (const listener of subscribers) listener();
}

export function useMarkdownReviewReveal(key: string | null) {
  return useSyncExternalStore(subscribe, () => pending?.key === key ? pending : null, () => null);
}
