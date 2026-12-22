import { createElement } from "../rt/react"

/** Paths of the Next app, as files of the static site, relative to the page being written. */
export function mapHref(href: string): string {
  const base: string = (globalThis as any).__BASE ?? ""
  if (!href || /^(https?:|mailto:|#|tel:)/.test(href)) return href
  const [p, hash = ""] = href.split("#")
  const h = hash ? `#${hash}` : ""
  const parts = p.split("/").filter(Boolean)
  if (!parts.length || parts[0] === "courses") return `${base}index.html${h}`
  if (parts[0] === "track" && parts[1]) return `${base}track/${parts[1]}.html${h}`
  if (parts[0] === "learn" && parts[1]) return `${base}learn/${parts[1]}.html${parts[2] ? `#${parts[2]}` : h}`
  return `${base}index.html${h}`
}

export default function Link({ href, children, prefetch: _p, replace: _r, scroll: _s, ...rest }: any) {
  return createElement("a", { href: mapHref(typeof href === "string" ? href : href?.pathname ?? "/"), ...rest }, children)
}
