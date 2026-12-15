export type ReviewIconVariant = "rounded" | "angular";

export function MarkdownReviewIcon({ variant }: { variant: ReviewIconVariant }) {
  if (variant === "angular") {
    return (
      <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="miter">
        <path d="M2 7.5 4 5.5h15l2 2v13l-3-2.5H4l-2-2z" />
        <path d="M9.5 5.5v3L6 12l3.5 3.5V18m1.8-8.3h7.1m-7.1 2.6h7.1m-7.1 2.6h4.9" />
      </svg>
    );
  }
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7.5a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 7.5V20l-3.5-3H5.5A2.5 2.5 0 0 1 3 14.5zM12.5 5v12" />
      <path d="m9.4 8.6-2.7 2.6 2.7 2.6m5.5-5h3.9m-3.9 2.5h3.9m-3.9 2.5h2.6" />
    </svg>
  );
}
