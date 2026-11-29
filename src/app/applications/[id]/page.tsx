// Edit page for one application (opened by clicking a row on the dashboard).
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EditApplicationForm } from "@/components/EditApplicationForm";
import { Header } from "@/components/Header";
import { getApplication } from "@/lib/sheets/applications";
import { getDetails } from "@/lib/sheets/system";
import { getSheetsApi } from "@/lib/server";

export default function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-4 px-4 pb-10 pt-5 lg:gap-8 lg:px-16 lg:pb-16 lg:pt-8">
        <Header variant="back" />
        <Suspense fallback={<div className="h-[600px] animate-pulse rounded-card bg-surface" aria-label="กำลังโหลด" />}>
          <ApplicationContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function ApplicationContent({ params }: { params: PageProps<"/applications/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const api = getSheetsApi();
  const app = await getApplication(api, id);
  if (!app) notFound();
  const details = await getDetails(api, id);

  return <EditApplicationForm app={app} details={details} />;
}
