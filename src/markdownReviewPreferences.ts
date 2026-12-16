import * as Schema from "effect/Schema";
import { readLocalStorageValue, useLocalStorage } from "~/hooks/useLocalStorage";

const checkpointKey = "markdownEditingT3Plugin.gitCheckpoints";
const autoCommitKey = "markdownEditingT3Plugin.autoCommit";

export function useReviewAutoCommit() {
  return useLocalStorage(autoCommitKey, false, Schema.Boolean);
}

export function readReviewAutoCommit() {
  return readLocalStorageValue(autoCommitKey, false, Schema.Boolean);
}

export function useReviewAuthor() {
  return useLocalStorage("markdownEditingT3Plugin.author", "", Schema.String);
}

export function useAutoArchiveDetachedReviews() {
  return useLocalStorage("markdownEditingT3Plugin.autoArchiveDetached", true, Schema.Boolean);
}

export function useReviewGitCheckpoints() {
  return useLocalStorage(checkpointKey, false, Schema.Boolean);
}

export function readReviewGitCheckpoints() {
  return readLocalStorageValue(checkpointKey, false, Schema.Boolean);
}
