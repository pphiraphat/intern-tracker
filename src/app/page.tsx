// Dashboard (home page). Data comes from src/lib/data.ts (empty until Google Sheets is connected).
// The header is static; everything that depends on "now" or on data renders per request inside <Suspense>.
import { connection } from "next/server";
import { Suspense } from "react";
import { ApplicationTable } from "@/components/ApplicationTable";
import { Header } from "@/components/Header";
import { StatTiles } from "@/components/StatTiles";
import { UpdatesCard } from "@/components/UpdatesCard";
import { UrgentCard } from "@/components/UrgentCard";
import { selectUrgent, summarize } from "@/lib/dashboard";
import { getApplications, getUpdates } from "@/lib/data";
import { greetingFor, todayIso } from "@/lib/dates";

export default function DashboardPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-4 px-4 pb-10 pt-5 lg:gap-8 lg:px-16 lg:pb-16 lg:pt-8">
        <Header />
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent />
        </Suspense>
      </main>
    </div>
  );
}

async function DashboardContent() {
  await connection();
  const [{ apps, error }, updates] = await Promise.all([getApplications(), getUpdates()]);
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Bangkok" }).format(now));
  const thaiDate = new Intl.DateTimeFormat("th-TH-u-ca-gregory", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Bangkok" }).format(now);

  return (
    <>
      <div className="pt-3 lg:pt-6">
        <h1 className="text-[34px] font-semibold leading-tight lg:text-[56px]">{greetingFor(hour)}</h1>
        {/* Gmail sync line comes back in stage 5, when there is a real last-sync time to show */}
        <p className="mt-1 text-[13px] text-muted lg:mt-2 lg:text-sm">{thaiDate} · ข้อมูลจาก Google Sheet</p>
      </div>

      {error && (
        <p role="alert" className="rounded-[20px] border border-st-rejected-fg/30 bg-st-rejected-bg px-5 py-4 text-sm font-medium text-st-rejected-fg">
          {error}
        </p>
      )}

      {/*
        Row height follows the content (empty → as tall as the stat tiles), capped at 430px.
        Each column carries the cap itself; past it, the lists scroll inside their cards.
        The black card stretches to the row height, so it always matches the right column.
      */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-[560px_minmax(0,1fr)]">
        <UrgentCard items={selectUrgent(apps, todayIso())} />
        <div className="flex min-h-0 flex-col gap-4 lg:max-h-[430px]">
          {/* no updates card below → tiles stretch so they match the black card's height */}
          <StatTiles {...summarize(apps)} className={updates.length === 0 ? "lg:flex-1" : ""} />
          <UpdatesCard items={updates} />
        </div>
      </div>

      <ApplicationTable apps={apps} />
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4 pt-3 lg:gap-8 lg:pt-6" aria-label="กำลังโหลด">
      <div className="h-12 w-64 rounded-2xl bg-surface lg:h-16 lg:w-96" />
      <div className="flex flex-col gap-4 lg:grid lg:h-[150px] lg:grid-cols-2 xl:grid-cols-[560px_minmax(0,1fr)]">
        <div className="h-36 rounded-card bg-ink/90 lg:h-full" />
        <div className="h-36 rounded-card bg-surface lg:h-full" />
      </div>
      <div className="h-96 rounded-card bg-surface" />
    </div>
  );
}
