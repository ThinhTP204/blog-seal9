// Only the three groups this site carries.
import { CATEGORIES as ALL } from "atlas:lib/categories.ts"
export const KEEP_CATS = ["systems", "cs", "data-sec"]
export const CATEGORIES = ALL.filter((c) => KEEP_CATS.includes(c.id))
export const KEEP_TRACKS = new Set(CATEGORIES.flatMap((c) => c.tracks))
