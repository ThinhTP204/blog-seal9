// Bun build plugin: atlas source compiles against the string-rendering React stand-in (rt/), with
// the Next.js and app-specific modules the static site does not have swapped for small shims.
// The atlas checkout comes from ATLAS_DIR (or the first command-line argument).
import type { BunPlugin } from "bun"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export const ATLAS = path.resolve(process.env.ATLAS_DIR ?? process.argv[2] ?? "../atlas")
if (!fs.existsSync(path.join(ATLAS, "content", "structure.json"))) throw new Error(`ATLAS_DIR does not look like the atlas repo: ${ATLAS}`)
const T = import.meta.dir

function file(p: string): string {
  for (const ext of ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"]) {
    const f = p + ext
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) continue
    // Bun refuses paths with "[[...x]]" segments (Next catch-all routes): use a copy; its imports are all aliases
    if (f.includes("[[")) { const c = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "seal9-route-")), path.basename(f)); fs.copyFileSync(f, c); return c }
    return f
  }
  throw new Error("cannot resolve " + p)
}

let lucideCache = ""
function lucideModule(): string {
  if (lucideCache) return lucideCache
  const dir = path.join(ATLAS, "node_modules/lucide-react/dist/esm")
  const index = fs.readFileSync(path.join(dir, "lucide-react.mjs"), "utf8")
  const fileOf = new Map<string, string>()
  for (const m of index.matchAll(/export \{([^}]*)\} from '\.\/icons\/([^']+)'/g)) for (const part of m[1].split(",")) { const name = part.trim().split(/\s+as\s+/)[1]; if (name) fileOf.set(name, m[2]) }
  const used = new Set<string>()
  const scan = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue
      const f = path.join(d, e.name)
      if (e.isDirectory()) scan(f)
      else if (/\.(tsx?|mjs)$/.test(e.name)) for (const m of fs.readFileSync(f, "utf8").matchAll(/import\s*\{([^}]*)\}\s*from\s*"lucide-react"/g)) for (const n of m[1].split(",")) { const k = n.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]; if (k) used.add(k) }
    }
  }
  for (const d of ["app", "components", "lib"]) scan(path.join(ATLAS, d))
  scan(T)
  lucideCache = [...used].filter((n) => fileOf.has(n)).map((n) => `export { default as ${n} } from ${JSON.stringify(path.join(dir, "icons", fileOf.get(n)!))}`).join("\n")
  return lucideCache
}

let lucidePath = ""
function lucideFile(): string {
  if (lucidePath) return lucidePath
  lucidePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "seal9-lucide-")), "lucide.mjs")
  fs.writeFileSync(lucidePath, lucideModule())
  return lucidePath
}

export function aliases(target: "ssr" | "browser"): BunPlugin {
  const map: Record<string, string> = {
    "react": `${T}/rt/react.ts`,
    "react/jsx-runtime": `${T}/rt/jsx-runtime.ts`,
    "react/jsx-dev-runtime": `${T}/rt/jsx-runtime.ts`,
    "server-only": `${T}/shims/empty.ts`,
    "next/link": `${T}/shims/link.ts`,
    "next/navigation": `${T}/shims/navigation.ts`,
    "@gsap/react": `${T}/shims/gsap-react.ts`,
    "@/lib/categories": `${T}/shims/categories.ts`,
    "@/lib/content": `${T}/shims/content.ts`,
    "@/components/home/progress-bits": `${T}/shims/progress-bits.tsx`,
    "@/components/track/track-bits": `${T}/shims/track-bits.tsx`,
    "@/components/lesson-sidebar": `${T}/shims/lesson-sidebar.tsx`,
    "@/components/player/lesson-player": `${T}/shims/lesson-player.tsx`,
  }
  if (target === "ssr") {
    map["gsap"] = `${T}/shims/gsap-stub.ts`
    map["gsap/MotionPathPlugin"] = `${T}/shims/gsap-stub.ts`
  }
  return {
    name: "atlas-alias",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (map[args.path]) return { path: map[args.path] }
        // "@/x" inside atlas, "atlas:x" from the shims: both are files of the atlas checkout
        if (args.path.startsWith("@/")) return { path: file(path.join(ATLAS, args.path.slice(2))) }
        if (args.path.startsWith("atlas:")) return { path: file(path.join(ATLAS, args.path.slice(6))) }
        // only the icons the code names, each from its own file, so the bundle stays small
        if (args.path === "lucide-react") return { path: lucideFile() }
        return undefined
      })
    },
  }
}
