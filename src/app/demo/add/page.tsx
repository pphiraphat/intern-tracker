// Dev-only: the add page in its review state with a sample posting (README screenshot).
import { AddPostingForm } from "@/components/AddPostingForm";
import { Header } from "@/components/Header";
import { mapExtractionToApplication } from "@/lib/mapExtraction";
import { DEMO_EXTRACTION, DEMO_POSTING_TEXT } from "../sampleData";

export default function DemoAdd() {
  const result = {
    extraction: DEMO_EXTRACTION,
    application: mapExtractionToApplication(DEMO_EXTRACTION, "https://careers.nova-robotics.example/robotics-intern"),
    sourceType: "text" as const,
    sourceText: DEMO_POSTING_TEXT,
    raw: JSON.stringify(DEMO_EXTRACTION),
    promptVersion: "demo",
  };
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-5 px-4 pb-10 pt-5 lg:gap-7 lg:px-16 lg:pb-16 lg:pt-8">
        <Header variant="back" />
        <div className="pt-3 lg:pt-6">
          <h1 className="text-[34px] font-semibold leading-tight lg:text-[56px]">เพิ่มประกาศ</h1>
          <p className="mt-1 text-[13px] text-muted lg:mt-2 lg:text-sm">วางประกาศ ตรวจข้อมูลที่ AI ดึงมา แล้วบันทึกลง Google Sheet</p>
        </div>
        <AddPostingForm demo={{ input: DEMO_POSTING_TEXT, result }} />
      </main>
    </div>
  );
}
