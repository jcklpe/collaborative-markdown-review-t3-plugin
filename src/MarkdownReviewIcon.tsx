export type ReviewIconVariant = "rounded" | "angular";

export function MarkdownReviewIcon({ variant }: { variant: ReviewIconVariant }) {
  const rounded = variant === "rounded";
  return (
    <svg
      className="size-6"
      viewBox="0 -1 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={7 / 6}
      strokeLinecap={rounded ? "round" : "butt"}
      strokeLinejoin={rounded ? "round" : "miter"}
    >
      {rounded ? (
        <>
          <path d="M3 7.5a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 7.5V20l-3.5-3H5.5A2.5 2.5 0 0 1 3 14.5zM12.5 5v12" />
          <path d="m9.4 8.6-2.7 2.6 2.7 2.6m5.5-5h3.9m-3.9 2.5h3.9m-3.9 2.5h2.6" />
        </>
      ) : (
        <>
          <path d="M2 7 4 5h15l2 2v13l-3-3H4l-2-2z" />
          <path d="M9.5 5v3L6 11.5l3.5 3.5v2m1.8-7.8h7.1m-7.1 2.6h7.1m-7.1 2.6h4.9" />
        </>
      )}
    </svg>
  );
}
