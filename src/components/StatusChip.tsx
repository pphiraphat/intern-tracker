// Colored pill showing an application's status. Colors match the Sheet's dropdown labels.
import type { Status } from "@/lib/types";

const STYLES: Record<Status, string> = {
  "ยังไม่สมัคร": "bg-st-todo-bg text-st-todo-fg",
  Applied: "bg-st-applied-bg text-st-applied-fg",
  "Pre-Screening": "bg-st-prescreen-bg text-st-prescreen-fg",
  Interviewed: "bg-st-interview-bg text-st-interview-fg",
  Offered: "bg-st-offered-bg text-st-offered-fg",
  "Rejected / Cancelled": "bg-st-rejected-bg text-st-rejected-fg",
  "No Response": "bg-st-noresp-bg text-st-noresp-fg",
};

export function StatusChip({ status }: { status: Status | "" }) {
  if (!status) return null;
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STYLES[status]}`}>{status}</span>;
}

/** Amber outlined pill for items the AI was not sure about. */
export function ReviewChip({ children = "ต้องตรวจ" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex whitespace-nowrap rounded-full border border-warn-line bg-warn-bg px-2.5 py-1 text-xs font-medium text-warn-text">
      {children}
    </span>
  );
}
