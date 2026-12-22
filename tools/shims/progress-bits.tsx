// The same markup as atlas's progress bits, rendered empty, with data-* hooks that
// assets/js/site.js fills from this browser's progress (localStorage "atlas-done").
import { ArrowRight, Play } from "lucide-react"
import Link from "next/link"

export function DoneCount({ ids }: { ids: string[] }) {
  return <span data-done-count={ids.join(",")}>0</span>
}

export function CourseProgress({ ids }: { ids: string[] }) {
  return (
    <div className="flex items-center gap-3" data-progress={ids.join(",")}>
      <div className="bar flex-1"><span data-progress-bar style={{ width: "0%" }} /></div>
      <span className="tnum text-[12px] font-semibold text-muted-foreground" data-progress-text>0/{ids.length}</span>
    </div>
  )
}

export function ContinueCard({ fallback }: { fallback: { id: string; title: string } }) {
  return (
    <Link href={`/learn/${fallback.id}/1`} className="group flex items-center gap-4 rounded-2xl border bg-card p-3 pr-4 shadow-panel transition-colors hover:border-[var(--blue-line)]">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Play className="size-5 translate-x-px fill-current" /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[12px] font-bold text-muted-foreground">Bài đầu tiên</span>
        <span className="truncate text-[14.5px] font-bold">{fallback.title}</span>
      </span>
      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}

export function LessonMark({ n }: { id: string; n: number }) {
  return <span className="tnum grid size-8 shrink-0 place-items-center rounded-full border bg-card text-[13px] font-bold text-text-2">{n}</span>
}
