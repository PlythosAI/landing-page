/**
 * The PlythosAI tree mark (the tree from the original bubble logo), drawn in the surrounding text colour.
 * Stroke 5.2 matches the wordmark's stems at the lockup's size; the viewBox hugs the stroke's outer edge.
 */
export default function TreeMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="17.06 13.29 65.88 67.84"
      fill="none"
      stroke="currentColor"
      strokeWidth={5.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M50 15.89V78.53M24.81 35.47 50 58.71 75.19 35.47M19.66 47.47H37.4M62.6 47.47H80.34M36.16 21.96 50 34.03 63.84 21.96" />
    </svg>
  );
}
