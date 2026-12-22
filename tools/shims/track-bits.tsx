// atlas's track bits with data-* hooks; assets/js/site.js fills them from this browser's progress.
import { ArrowRight, Check, Play } from "lucide-react"
import Link from "next/link"

export function TrackContinue({ ids, first }: { ids: string[]; first: string }) {
  return (
    <Link href={`/learn/${first}/1`} className="btn-primary group h-12 rounded-2xl px-5 text-[15px]" data-continue={ids.join(",")}>
      <Play className="size-4 fill-current" />
      <span className="flex flex-col items-start leading-tight">
        <span data-continue-label>Bắt đầu khóa học</span>
        <span className="max-w-[220px] truncate text-[11.5px] font-semibold opacity-80" data-continue-title hidden />
      </span>
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}

export function TrackRing({ ids }: { ids: string[] }) {
  const C = 2 * Math.PI * 22
  return (
    <div className="flex items-center gap-3" data-ring={ids.join(",")}>
      <svg viewBox="0 0 52 52" className="size-12 -rotate-90" aria-hidden>
        <circle cx="26" cy="26" r="22" fill="none" stroke="var(--line)" strokeWidth="5" />
        <circle cx="26" cy="26" r="22" fill="none" stroke="var(--blue-500)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`0 ${C.toFixed(1)}`} style={{ transition: "stroke-dasharray .8s cubic-bezier(.2,.7,.2,1)" }} data-ring-arc />
      </svg>
      <span className="flex flex-col leading-tight">
        <span className="tnum text-[15px] font-extrabold" data-ring-text>0/{ids.length}</span>
        <span className="text-[12px] font-semibold text-muted-foreground">bài đã xong</span>
      </span>
    </div>
  )
}

export function DoneMark({ id }: { id: string }) {
  return <span hidden data-done-mark={id} className="absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-full bg-[var(--blue-500)] text-white shadow-md dark:text-[#0c1520]" aria-label="Đã học xong"><Check className="size-3.5" strokeWidth={3} /></span>
}

export function ModuleBar({ ids }: { ids: string[] }) {
  return (
    <span className="flex items-center gap-2" data-progress={ids.join(",")}>
      <span className="relative h-1 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
        <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--tone-r,var(--blue-500))] transition-[width] duration-700" data-progress-bar style={{ width: "0%" }} />
      </span>
      <span className="tnum text-[11px] font-bold text-muted-foreground" data-progress-text>0/{ids.length}</span>
    </span>
  )
}
