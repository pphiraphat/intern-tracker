// Small outline icons (Tabler style) as inline SVG, so no icon library is needed.
type IconProps = { className?: string };

const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const IconList = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M9 6h11M9 12h11M9 18h11M5 6v.01M5 12v.01M5 18v.01" /></svg>
);
export const IconSend = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M10 14 21 3M21 3l-6.5 18a.55.55 0 0 1-1 0L10 14l-7-3.5a.55.55 0 0 1 0-1L21 3" /></svg>
);
export const IconCalendar = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM16 3v4M8 3v4M4 11h16" /></svg>
);
export const IconArrowUpRight = ({ className }: IconProps) => (
  <svg {...base} width={14} height={14} className={className}><path d="M7 17 17 7M9 7h8v8" /></svg>
);
export const IconPlus = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconSparkle = ({ className }: IconProps) => (
  <svg {...base} width={16} height={16} className={className}><path d="M12 3c.5 4.5 4.5 8.5 9 9-4.5.5-8.5 4.5-9 9-.5-4.5-4.5-8.5-9-9 4.5-.5 8.5-4.5 9-9z" /></svg>
);
export const IconChevronDown = ({ className }: IconProps) => (
  <svg {...base} width={14} height={14} className={className}><path d="m6 9 6 6 6-6" /></svg>
);
export const IconMenu = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const IconX = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M18 6 6 18M6 6l12 12" /></svg>
);
/** Green "S" badge standing for Google Sheets (a plain letter mark, not Google's logo). */
export const SheetsBadge = ({ className = "" }: IconProps) => (
  <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-md bg-[#1e8e3e] text-[13px] font-semibold text-white ${className}`}>
    S
  </span>
);
export const IconArrowLeft = ({ className }: IconProps) => (
  <svg {...base} width={16} height={16} className={className}><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
);
