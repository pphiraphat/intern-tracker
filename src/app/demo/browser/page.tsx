// Dev-only: a drawn Chrome window for the extension demo clip. A headless browser has no toolbar, so the
// tab strip, address bar and the pinned InternTracker button are drawn here, with the real pages shown in
// the frame below. record-demos.ts clicks the button, then switches to a new tab with the add page,
// just like the real extension (extension/background.js) opens <app>/add?from=extension next to the posting.

const POSTING_HOST = "careers.nova-robotics.example";
const POSTING_PATH = "/jobs/robotics-intern";

function Globe() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5f6368" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
    </svg>
  );
}

function NavIcon({ d }: { d: string }) {
  return (
    <span className="grid h-8 w-8 place-items-center rounded-full text-[#474747]">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
}

export default function DemoBrowser() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#dfe3e9] font-sans">
      {/* tab strip */}
      <div className="flex h-[42px] shrink-0 items-end gap-0.5 px-2">
        <div id="tab-posting" data-active="true" className="demo-tab">
          <span className="grid h-4 w-4 place-items-center rounded-sm bg-[#14213d] text-[9px] font-bold text-[#fca311]">N</span>
          <span className="truncate">Robotics Software Intern | Nova Robotics</span>
        </div>
        <div id="tab-app" data-active="false" className="demo-tab" style={{ display: "none" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" width={16} height={16} alt="" />
          <span className="truncate">เพิ่มประกาศ · InternTracker</span>
        </div>
        <span className="mb-2 ml-1 grid h-7 w-7 place-items-center text-xl leading-none text-[#474747]">+</span>
      </div>

      {/* toolbar */}
      <div className="flex h-[46px] shrink-0 items-center gap-1 bg-white px-2">
        <NavIcon d="M19 12H5M11 6l-6 6 6 6" />
        <NavIcon d="M5 12h14M13 6l6 6-6 6" />
        <NavIcon d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
        <div className="mx-1 flex h-9 flex-1 items-center gap-2.5 rounded-full bg-[#eef1f5] px-4 text-[14px]">
          <Globe />
          <span id="omnibox" className="truncate">
            <span className="text-[#1f1f1f]">{POSTING_HOST}</span>
            <span className="text-[#5f6368]">{POSTING_PATH}</span>
          </span>
        </div>
        {/* the pinned extension button (InternTracker's toolbar icon) */}
        <span id="ext-button" className="relative grid h-8 w-8 place-items-center rounded-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" width={18} height={18} alt="InternTracker" />
          <span
            id="ext-tooltip"
            className="absolute right-0 top-10 z-10 whitespace-nowrap rounded bg-[#3c4043] px-2 py-1 text-xs text-white opacity-0"
          >
            เพิ่มประกาศนี้ใน InternTracker
          </span>
        </span>
        {/* the extensions (puzzle) menu */}
        <NavIcon d="M10 4h4v3a2 2 0 1 0 4 0V4h2v6h-3a2 2 0 1 0 0 4h3v6h-6v-3a2 2 0 1 0-4 0v3H4v-6h3a2 2 0 1 0 0-4H4V4z" />
        <span className="mx-1 grid h-7 w-7 place-items-center rounded-full bg-[#c4c7c5]">
          <svg width="28" height="28" viewBox="0 0 40 40">
            <circle cx="20" cy="15" r="7" fill="#fff" />
            <path d="M5 42c1.4-9 7.6-14 15-14s13.6 5 15 14z" fill="#fff" />
          </svg>
        </span>
        <NavIcon d="M12 5h.01M12 12h.01M12 19h.01" />
      </div>
      <div className="h-px shrink-0 bg-[#e3e3e3]" />

      <iframe id="page" src="/demo/posting" title="page" className="w-full flex-1 border-0 bg-white" />

      <style>{`
        .demo-tab { display: flex; align-items: center; gap: 8px; width: 240px; height: 34px; padding: 0 12px;
          border-radius: 10px 10px 0 0; font-size: 12px; color: #1f1f1f; }
        .demo-tab[data-active="true"] { background: #fff; }
        .demo-tab[data-active="false"] { color: #474747; }
      `}</style>
    </div>
  );
}
