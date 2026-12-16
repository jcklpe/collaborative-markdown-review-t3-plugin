#!/usr/bin/env bash
set -euo pipefail
plugin_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source_dir="${1:?Usage: bash apply.sh /path/to/t3-source}"
destination="$source_dir/apps/web/src/components/files"

files=(
  MarkdownReview.tsx
  MarkdownReviewCitationDetails.tsx
  MarkdownReviewIcon.tsx
  MarkdownReviewMessage.tsx
  MarkdownReviewSelection.tsx
  criticMarkup.ts
  markdownReview.css
  markdownReviewCitation.ts
  markdownReviewAutoCommit.ts
  markdownReviewAutoCommitHost.ts
  markdownReviewPreferences.ts
  markdownReviewRenderedSelection.ts
  markdownReviewReveal.ts
)
for file in "${files[@]}"; do
  if [ -e "$destination/$file" ]; then
    printf 'Refusing to overwrite %s\n' "$destination/$file" >&2
    exit 1
  fi
done
git -C "$source_dir" apply --check "$plugin_dir/patches/t3-file-preview.patch"
git -C "$source_dir" apply "$plugin_dir/patches/t3-file-preview.patch"
for file in "${files[@]}"; do
  cp "$plugin_dir/src/$file" "$destination/"
done
