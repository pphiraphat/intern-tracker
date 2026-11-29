// Dev-only: the edit page with a sample application (README screenshot).
import { EditApplicationForm } from "@/components/EditApplicationForm";
import { Header } from "@/components/Header";
import { DEMO_EDIT_APP, DEMO_EDIT_DETAILS } from "../sampleData";

export default function DemoEdit() {
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-4 px-4 pb-10 pt-5 lg:gap-8 lg:px-16 lg:pb-16 lg:pt-8">
        <Header variant="back" />
        <EditApplicationForm app={DEMO_EDIT_APP} details={DEMO_EDIT_DETAILS} />
      </main>
    </div>
  );
}
