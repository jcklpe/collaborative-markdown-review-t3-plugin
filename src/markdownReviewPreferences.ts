import * as Schema from "effect/Schema";
import { useLocalStorage } from "~/hooks/useLocalStorage";

export function useReviewAuthor() {
  return useLocalStorage("markdownEditingT3Plugin.author", "", Schema.String);
}
