// Dev-only: the dashboard with sample data (README screenshot). Same components as the real page.
import { ApplicationTable } from "@/components/ApplicationTable";
import { Header } from "@/components/Header";
import { StatTiles } from "@/components/StatTiles";
import { UpdatesCard } from "@/components/UpdatesCard";
import { UrgentCard } from "@/components/UrgentCard";
import { selectUrgent, summarize } from "@/lib/dashboard";
import { greetingFor } from "@/lib/dates";
import { DEMO_APPS, DEMO_TODAY, DEMO_UPDATES } from "./sampleData";

export default function DemoDashboard() {
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-4 px-4 pb-10 pt-5 lg:gap-8 lg:px-16 lg:pb-16 lg:pt-8">
        <Header />
        <div className="pt-3 lg:pt-6">
          <h1 className="text-[34px] font-semibold leading-tight lg:text-[56px]">{greetingFor(14)}</h1>
          <p className="mt-1 text-[13px] text-muted lg:mt-2 lg:text-sm">วันอาทิตย์ที่ 29 พฤศจิกายน · ข้อมูลจาก Google Sheet</p>
        </div>
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-[560px_minmax(0,1fr)]">
          <UrgentCard items={selectUrgent(DEMO_APPS, DEMO_TODAY)} />
          <div className="flex min-h-0 flex-col gap-4 lg:max-h-[430px]">
            <StatTiles {...summarize(DEMO_APPS)} />
            <UpdatesCard items={DEMO_UPDATES} />
          </div>
        </div>
        <ApplicationTable apps={DEMO_APPS} />
      </main>
    </div>
  );
}
