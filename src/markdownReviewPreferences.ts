import * as Schema from "effect/Schema";
import { readLocalStorageValue, useLocalStorage } from "~/hooks/useLocalStorage";

const checkpointKey = "markdownEditingT3Plugin.gitCheckpoints";

export function useReviewAuthor() {
  return useLocalStorage("markdownEditingT3Plugin.author", "", Schema.String);
}

export function useReviewGitCheckpoints() {
  return useLocalStorage(checkpointKey, false, Schema.Boolean);
}

export function readReviewGitCheckpoints() {
  return readLocalStorageValue(checkpointKey, false, Schema.Boolean);
}

export function useResolvedReviewHistory() {
  return useLocalStorage("markdownEditingT3Plugin.keepResolvedHistory", true, Schema.Boolean);
}
