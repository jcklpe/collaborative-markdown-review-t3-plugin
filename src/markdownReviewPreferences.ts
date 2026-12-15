import * as Schema from "effect/Schema";
import { readLocalStorageValue, useLocalStorage } from "~/hooks/useLocalStorage";

const checkpointKey = "markdownEditingT3Plugin.gitCheckpoints";
export const savedReviewSectionPrefix = "markdown-review-file:";

export function useReviewAuthor() {
  return useLocalStorage("markdownEditingT3Plugin.author", "", Schema.String);
}

export function useReviewGitCheckpoints() {
  return useLocalStorage(checkpointKey, false, Schema.Boolean);
}

export function readReviewGitCheckpoints() {
  return readLocalStorageValue(checkpointKey, false, Schema.Boolean);
}
