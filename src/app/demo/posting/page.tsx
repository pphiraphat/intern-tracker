// Dev-only: a made-up company careers page, used as the "posting page" in the Chrome-extension demo clip.
import { DEMO_POSTING_TEXT } from "../sampleData";

export default function DemoPosting() {
  const [title, ...rest] = DEMO_POSTING_TEXT.split("\n");
  return (
    <div className="min-h-dvh bg-[#f4f6fb]">
      <header className="flex items-center justify-between bg-[#14213d] px-8 py-4 text-white">
        <span className="text-lg font-semibold tracking-wide">NOVA ROBOTICS · Careers</span>
        <nav className="flex gap-6 text-sm opacity-80">
          <span>Jobs</span>
          <span>Life at Nova</span>
          <span>Students</span>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-sm text-[#5f6368]">Internship · Bangkok (hybrid)</p>
        <h1 className="mt-1 text-3xl font-semibold text-[#14213d]">{title.split(" — ")[1] ?? title}</h1>
        <article className="mt-6 whitespace-pre-line rounded-2xl bg-white p-8 leading-relaxed text-[#202124] shadow-sm">{rest.join("\n").trim()}</article>
        <button className="mt-6 rounded-full bg-[#fca311] px-6 py-3 font-semibold text-[#14213d]">Apply now</button>
      </main>
    </div>
  );
}
