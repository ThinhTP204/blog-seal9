// The atlas content loaders, limited to the courses of the three groups.
import * as real from "atlas:lib/content.ts"
import type { Structure } from "atlas:lib/types.ts"
import { KEEP_TRACKS } from "./categories"

let cached: Promise<Structure> | undefined
export function getStructure(): Promise<Structure> {
  cached ??= real.getStructure().then((s) => {
    const mods = s.mods.filter((m) => KEEP_TRACKS.has(m.track))
    const ids = new Set(mods.flatMap((m) => m.lessons))
    return { tracks: s.tracks.filter((t) => KEEP_TRACKS.has(t.id)), mods, lessons: Object.fromEntries(Object.entries(s.lessons).filter(([id]) => ids.has(id))) }
  })
  return cached
}
export const getLesson = real.getLesson
export const voicedLessons = real.voicedLessons
export const glossaryFor = real.glossaryFor
export const lessonContext = real.lessonContext
export async function getGlossary() {
  const s = await getStructure()
  const ids = new Set(Object.keys(s.lessons))
  return (await real.getGlossary()).filter((g) => g.lessons?.some((l) => ids.has(l)))
}
