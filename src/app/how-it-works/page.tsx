// Public explainer: an interactive walkthrough of the architecture (linked from the README).
// No login and no data — only how the parts fit together.
import Link from "next/link";
import { Suspense } from "react";
import { FlowExplorer } from "@/components/FlowExplorer";
import { Logo } from "@/components/Logo";

export const metadata = {
  title: "How InternTracker works",
  description: "An interactive walkthrough of InternTracker's architecture: adding a posting, Gmail sync, and Sheet → Calendar sync.",
};

export default function HowItWorksPage(props: PageProps<"/how-it-works">) {
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-6 px-4 pb-12 pt-5 lg:gap-8 lg:px-16 lg:pb-16 lg:pt-8">
        <header className="flex items-center justify-between">
          <span className="flex min-h-11 items-center gap-2.5">
            <Logo className="size-6 lg:size-7" />
            <span className="text-lg font-medium lg:text-xl">InternTracker</span>
          </span>
          <a href="https://github.com/pphiraphat/intern-tracker" className="flex min-h-11 items-center text-sm text-muted hover:text-ink">
            GitHub ↗
          </a>
        </header>
        <div className="pt-2 lg:pt-4">
          <h1 className="text-[34px] font-semibold leading-tight lg:text-[52px]">How it works</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted lg:text-base">
            A personal assistant for internship applications. Pick a flow and press play to follow a posting, an HR email, or a Sheet edit through the system.
          </p>
        </div>
        <Suspense fallback={<FlowExplorer />}>
          <FlowFromQuery searchParams={props.searchParams} />
        </Suspense>
        <p className="text-xs text-muted">
          Built with Next.js, Gemini, Google Sheets / Calendar / Gmail, Apps Script and a Chrome extension · <Link href="/login" className="underline">Owner login</Link>
        </p>
      </main>
    </div>
  );
}

/** ?flow=…&step=… opens a specific step (deep links, GIF frames). */
async function FlowFromQuery({ searchParams }: { searchParams: PageProps<"/how-it-works">["searchParams"] }) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <FlowExplorer query={{ flow: one(q.flow), step: one(q.step) }} />;
}
