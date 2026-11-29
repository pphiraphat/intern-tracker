// Three summary tiles (style C2): tinted tile, white icon box, number + label.
import { IconCalendar, IconList, IconSend } from "./icons";

type Props = { total: number; waiting: number; interviews: number; className?: string };

/** Pass className="lg:flex-1" to let the tiles stretch to the row height (used when nothing sits below them). */
export function StatTiles({ total, waiting, interviews, className = "" }: Props) {
  const tiles = [
    { n: total, label: "ทั้งหมด", short: "ทั้งหมด", Icon: IconList, tile: "bg-tile-gray", icon: "text-st-todo-fg", text: "text-muted" },
    { n: waiting, label: "สมัครแล้ว รอผล", short: "รอผล", Icon: IconSend, tile: "bg-tile-yellow", icon: "text-tile-yellow-fg", text: "text-tile-yellow-text" },
    { n: interviews, label: "นัดสัมภาษณ์", short: "สัมภาษณ์", Icon: IconCalendar, tile: "bg-tile-blue", icon: "text-accent", text: "text-tile-blue-text" },
  ];
  return (
    <div className={`grid grid-cols-3 gap-2.5 lg:gap-4 ${className}`}>
      {tiles.map(({ n, label, short, Icon, tile, icon, text }) => (
        <div key={label} className={`flex min-w-0 flex-col gap-3 rounded-[20px] p-4 lg:rounded-card lg:p-5 xl:flex-row xl:items-center xl:gap-4 xl:p-6 ${tile}`}>
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl bg-white lg:size-11 ${icon}`}>
            <Icon />
          </span>
          <div>
            <p className="text-[28px] font-medium leading-tight tabular-nums lg:text-4xl">{n}</p>
            <p className={`text-xs lg:text-sm ${text}`}>
              <span className="xl:hidden">{short}</span>
              <span className="hidden xl:inline">{label}</span>
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
