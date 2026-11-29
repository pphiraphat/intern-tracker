import { Header } from "@/components/Header";
import { AddPostingForm } from "@/components/AddPostingForm";

export default function AddPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="bg-glow" aria-hidden />
      <main className="relative mx-auto flex max-w-[1440px] flex-col gap-5 px-4 pb-10 pt-5 lg:gap-7 lg:px-16 lg:pb-16 lg:pt-8">
        <Header variant="back" />
        <div className="pt-3 lg:pt-6">
          <h1 className="text-[34px] font-semibold leading-tight lg:text-[56px]">เพิ่มประกาศ</h1>
          <p className="mt-1 text-[13px] text-muted lg:mt-2 lg:text-sm">วางประกาศ ตรวจข้อมูลที่ AI ดึงมา แล้วบันทึกลง Google Sheet</p>
        </div>
        <AddPostingForm />
      </main>
    </div>
  );
}
