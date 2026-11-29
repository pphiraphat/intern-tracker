// InternTracker logo (variant B): black rounded square with a white "iT" monogram.
// The T's arm runs across the top and stands in for the i's dot; the i's stem sits under it with a gap.
// Grid (32×32): every stroke is 5 wide; the group is centered (x 6.5–25.5, y 7–25).
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label="InternTracker">
      <rect width="32" height="32" rx="10" fill="#0b0b0c" />
      <g fill="#ffffff">
        {/* i stem (its "dot" is the bar above) */}
        <rect x="7" y="13.5" width="5" height="11.5" rx="1.2" />
        {/* full-width bar + T stem */}
        <path d="M7.7 7h16.6a1.2 1.2 0 0 1 1.2 1.2v2.6a1.2 1.2 0 0 1-1.2 1.2h-4.8v11.8a1.2 1.2 0 0 1-1.2 1.2h-2.6a1.2 1.2 0 0 1-1.2-1.2V12H7.7a1.2 1.2 0 0 1-1.2-1.2V8.2A1.2 1.2 0 0 1 7.7 7z" />
      </g>
    </svg>
  );
}
