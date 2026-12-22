// Writes every page and data file of the static site from the atlas pages themselves: the
// server components render through rt/react.ts to HTML, the client parts become data-* hooks
// that assets/js/*.js bring to life. Runs with the atlas checkout as working directory.
import fs from "node:fs"
import path from "node:path"
import { render } from "../rt/react"
import CoursesPage from "@/app/courses/page"
import TrackPage, { generateMetadata as trackMeta } from "@/app/track/[id]/page"
import LearnPage, { generateMetadata as learnMeta } from "@/app/learn/[id]/[[...step]]/page"
import LearnLayout from "@/app/learn/layout"
import { SiteFooter } from "@/components/site-footer"
import { getGlossary, getLesson, getStructure, glossaryFor, lessonContext, voicedLessons } from "@/lib/content"
import { splitTitle } from "@/lib/text"
import { MARK_SVG, SearchDialog, Seal9Mark, SiteHeader, Wordmark } from "./chrome"

const OUT = process.env.OUT_DIR!
const FONT_VARS = process.env.FONT_VARS ?? ""
const g = globalThis as any
const write = (rel: string, s: string) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s) }
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

// light is the default here; dark only for someone who picked it
const THEME = `document.documentElement.classList.add('js');try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`

const FOOT_BRAND = render(<a href="__HOME__" className="flex items-center gap-2.5"><Seal9Mark size={34} /><Wordmark className="text-[21px]" /></a>)
// decorative tones of atlas (course colors, module colors) become the two sky ramps of SEAL9;
// the lesson thumbnails keep the stage's own tones
const TONE: Record<string, string> = { blue: "sky", teal: "sky", mint: "sky", green: "sky", slate: "sky", sand: "sky", yellow: "sky", violet: "sea", pink: "sea", orange: "sea", red: "sea", rust: "sea" }
function seaTones(html: string) {
  return html.split(/(<svg[^>]*class="mini-scene[\s\S]*?<\/svg>)/).map((part, i) => (i % 2 ? part : part.replace(/var\(--(blue|teal|mint|green|slate|sand|yellow|violet|pink|orange|red|rust)-(t|l|r)\)/g, (_, t, f) => `var(--${TONE[t]}-${f})`))).join("")
}
function tidy(html: string, base: string) {
  return seaTones(html)
    // no skyline in the footer
    .replace(/<div class="site-footer__sky">[\s\S]*?<\/svg><\/div>/, "")
    .replace('class="grid grid-cols-1 gap-10 border-t pt-10', 'class="grid grid-cols-1 gap-10 pt-10')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    // pages of atlas this site does not carry
    .replace(/<a href="[^"]*" class="footer-link">(Dự án thực tế|Tạo dự án của bạn|Thuật ngữ)<\/a>/g, "")
    // SEAL9 brand, no author credit or source link
    .replace(/<a href="[^"]*" class="flex items-center gap-2\.5"><svg viewBox="0 0 40 40"[\s\S]*?<\/a>/, FOOT_BRAND.replace("__HOME__", `${base}index.html`))
    .replace(/<a href="https:\/\/github\.com\/[^"]*"[^>]*class="author-card[^"]*"[\s\S]*?<\/a>/g, "")
    .replace(/<a href="https:\/\/github\.com\/[^"]*"[^>]*class="footer-link">Mã nguồn<\/a>/g, "")
    .replace(/© (\d{4}) [^·<]+·/g, "© $1 SEAL9 ·")
    .replace(/(<p class="site-footer__word"[^>]*>)[^<]*(<\/p>)/, "$1SEAL9$2")
}

function doc({ title, description, base, body, footer, solid, scripts }: { title: string; description: string; base: string; body: string; footer: string; solid?: boolean; scripts: string[] }) {
  return `<!DOCTYPE html>
<html lang="vi" class="${FONT_VARS} h-full antialiased">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#ffffff">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="icon" href="${base}favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="${base}apple-touch-icon.png">
<meta property="og:site_name" content="SEAL9">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<script>${THEME}</script>
<link rel="stylesheet" href="${base}assets/css/site.css">
<link rel="stylesheet" href="${base}assets/css/seal9.css">
<link rel="stylesheet" href="${base}assets/css/static.css">
</head>
<body class="flex min-h-full flex-col">
${render(<SiteHeader solid={solid} />)}
<main class="flex-1">${tidy(body, base)}</main>
${tidy(footer, base)}
${render(<SearchDialog />)}
${scripts.map((s) => `<script src="${base}${s}"></script>`).join("\n")}
</body>
</html>
`
}

const s = await getStructure()
const voiced = await voicedLessons()
const glossary = await getGlossary()
const lessonIds = s.mods.flatMap((m) => m.lessons)
const footer = () => render(<SiteFooter tracks={s.tracks.map((t) => ({ id: t.id, title: splitTitle(t.vi_title ?? t.title).vi, lessons: s.mods.filter((m) => m.track === t.id).reduce((n, m) => n + m.lessons.length, 0) }))} lessons={lessonIds.length} voiced={lessonIds.filter((l) => voiced.has(l)).length} terms={glossary.length} />)
const siteJs = ["assets/vendor/gsap.min.js", "assets/vendor/MotionPathPlugin.min.js", "data/catalog.js", "assets/js/site.js"]

// ——— catalog (the entry page) ———
g.__BASE = ""; g.__PATH = "/courses"
write("favicon.svg", MARK_SVG)
write("index.html", doc({ title: "Khóa học · SEAL9", description: `${s.tracks.length} khóa học tiếng Việt chia theo nhóm: Kiến trúc & Hệ thống, Nền tảng lập trình, Dữ liệu & Bảo mật. Mỗi bài là một sơ đồ isometric chuyển động theo từng bước, có giọng đọc và phụ đề.`, base: "", body: render(await CoursesPage()), footer: footer(), scripts: siteJs }))

// ——— one page per course ———
for (const t of s.tracks) {
  g.__BASE = "../"; g.__PATH = `/track/${t.id}`
  const params = Promise.resolve({ id: t.id })
  const meta: any = await trackMeta({ params } as any)
  write(`track/${t.id}.html`, doc({ title: `${meta.title} · SEAL9`, description: meta.description ?? "", base: "../", body: render(await TrackPage({ params } as any)), footer: footer(), scripts: siteJs }))
}

// ——— the lessons: one page each, the lesson itself as a data script ———
const sidebar = {
  total: lessonIds.length,
  courses: s.tracks.map((t) => ({
    id: t.id,
    title: splitTitle(t.vi_title ?? t.title).vi,
    mods: s.mods.filter((m) => m.track === t.id).map((m) => ({
      id: m.id, num: m.num, title: splitTitle(m.vi_title ?? m.title).vi,
      lessons: m.lessons.map((lid) => ({ id: lid, title: splitTitle(s.lessons[lid]?.vi_title ?? s.lessons[lid]?.title).vi, minutes: s.lessons[lid]?.minutes ?? 0, voiced: voiced.has(lid) })),
    })),
  })),
}
const search = s.mods.flatMap((m) => m.lessons.map((id) => {
  const meta = s.lessons[id]
  const t = splitTitle(meta?.vi_title ?? meta?.title)
  return { id, vi: t.vi, en: t.en ?? meta?.title ?? id, mod: splitTitle(m.vi_title ?? m.title).vi, voiced: voiced.has(id) }
}))
write("data/catalog.js", `window.__CATALOG=${JSON.stringify({ ...sidebar, search })};\n`)

const atlas = process.cwd()
for (const id of lessonIds) {
  const lesson = await getLesson(id)
  if (!lesson) throw new Error(`missing lesson ${id}`)
  const ctx = await lessonContext(id)
  const terms = await glossaryFor(id)
  const tf = path.join(atlas, "public", "audio", id, "timing.json")
  const timing = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, "utf8")) : null
  if (timing) for (const st of timing.steps) if (st.file) st.file = String(st.file).replace(/^\//, "")
  write(`data/lessons/${id}.js`, `window.__LESSON=${JSON.stringify({ lesson, terms, next: ctx.next, timing })};\n`)

  g.__BASE = "../"; g.__PATH = `/learn/${id}`
  const params = Promise.resolve({ id, step: [] as string[] })
  const meta: any = await learnMeta({ params } as any)
  const page = await LearnPage({ params } as any)
  const body = render(await LearnLayout({ children: page } as any))
  write(`learn/${id}.html`, doc({
    title: `${meta.title} · SEAL9`, description: meta.description ?? "", base: "../", body, footer: "", solid: true,
    scripts: [...siteJs, `data/lessons/${id}.js`, "assets/js/stage-kit.js", "assets/js/stage.js", "assets/js/player.js"],
  }))
}
console.log(`pages: 1 catalog, ${s.tracks.length} courses, ${lessonIds.length} lessons`)
fs.writeFileSync(path.join(OUT, ".lesson-ids"), lessonIds.join("\n"))
