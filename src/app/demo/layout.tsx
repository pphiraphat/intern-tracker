// Dev-only pages with sample data, used to take the README screenshots (npm run dev → /demo, /demo/add, /demo/edit).
// They do not exist on a deployed site: 404 outside `next dev` (and the login check is skipped only in dev).
import { notFound } from "next/navigation";

export default function DemoLayout({ children }: LayoutProps<"/demo">) {
  if (process.env.NODE_ENV !== "development") notFound();
  return children;
}
