// The site header of atlas (components/site-header.tsx) as static markup, branded SEAL9: the
// mark and wordmark, the course tab, search and the theme switch. The search dialog and the theme
// switch are wired by assets/js/site.js.
import { BookOpen, Moon, Search, Sun } from "lucide-react"
import Link from "next/link"

/** The SEAL9 mark: a sky rounded square with a white "9" drawn as strokes (no font needed). */
export const MARK_SVG = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="8" fill="#0ea5e9"/><circle cx="15.6" cy="12.6" r="5" fill="none" stroke="#fff" stroke-width="3.4"/><path d="M20.6 12.6v5c0 4.2-2.7 6.9-7 6.9" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/></svg>`

export function Seal9Mark({ size = 30 }: { size?: number }) {
  return <span className="seal9-mark" style={{ width: size, height: size }} aria-hidden dangerouslySetInnerHTML={{ __html: MARK_SVG }} />
}
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`seal9-word ${className}`}>SEAL<span className="seal9-word__nine">9</span></span>
}

export function SiteHeader({ solid }: { solid?: boolean }) {
  return (
    <header className={`site-header${solid ? " is-solid" : ""}`} data-site-header>
      <div className="mx-auto flex h-14 max-w-[1720px] items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Link href="/" className="brand group flex items-center gap-2.5" aria-label="SEAL9, trang chủ">
          <Seal9Mark size={32} />
          <span className="flex flex-col leading-none max-[440px]:hidden">
            <Wordmark className="text-[18px]" />
            <span className="mt-0.5 hidden text-[11px] font-semibold text-muted-foreground lg:block">bài giảng có giọng đọc</span>
          </span>
        </Link>
        <nav className="seg-nav relative ml-1 flex items-center gap-0.5 sm:ml-3" data-seg-nav>
          <span className="seg-nav__pill" data-seg-pill aria-hidden style={{ width: 0 }} />
          <Link href="/courses" aria-current="page" className="seg-nav__link is-on"><BookOpen className="size-4 max-lg:hidden" />Khóa học</Link>
        </nav>
        <span className="flex-1" />
        <button type="button" className="search-btn" aria-label="Tìm bài học" data-open-search>
          <Search className="size-4 shrink-0" />
          <span className="flex-1 text-left max-lg:hidden">Tìm bài học…</span>
          <kbd className="kbd-iso max-lg:hidden">⌘K</kbd>
        </button>
        <button type="button" aria-label="Đổi giao diện sáng tối" className="theme-btn" data-theme-toggle>
          <Sun className="theme-btn__sun size-4" />
          <Moon className="theme-btn__moon size-4" />
        </button>
      </div>
    </header>
  )
}

/** The lesson finder (⌘K): filled and filtered by assets/js/site.js from data/catalog.js. */
export function SearchDialog() {
  return (
    <div className="sd" data-search hidden>
      <div className="sd__scrim" data-search-close />
      <div className="sd__box" role="dialog" aria-modal="true" aria-label="Tìm bài học">
        <div className="sd__field">
          <Search className="size-4 shrink-0 opacity-60" />
          <input type="search" placeholder="Tìm bài học" autoComplete="off" spellCheck={false} data-search-input />
          <kbd className="kbd-iso">Esc</kbd>
        </div>
        <ul className="sd__list" role="listbox" data-search-list />
      </div>
    </div>
  )
}
