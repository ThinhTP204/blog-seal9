// A tiny stand-in for React that renders an element tree to an HTML/SVG string.
// Hooks behave as on a server render: state is the initial value, effects never run.

export const Fragment = Symbol.for("rt.fragment")
const CTX = Symbol.for("rt.context")

export type El = { $el: 1; t: any; p: any }
export function createElement(t: any, props?: any, ...kids: any[]): El {
  const p = { ...(props || {}) }
  if (kids.length) p.children = kids.length === 1 ? kids[0] : kids
  return { $el: 1, t, p }
}
export function jsx(t: any, props: any): El { return { $el: 1, t, p: props || {} } }
export const jsxs = jsx
export const jsxDEV = jsx
export const isValidElement = (x: any) => !!x && x.$el === 1
export const cloneElement = (e: El, props: any) => ({ ...e, p: { ...e.p, ...props } })

export function createContext<T>(def: T) {
  const c: any = { [CTX]: true, _v: def }
  c.Provider = c
  c.Consumer = (p: any) => p.children(c._v)
  return c
}
export const useContext = (c: any) => c._v
export const use = (c: any) => (c && c[CTX] ? c._v : c)
export const forwardRef = (fn: any) => (p: any) => fn(p, null)
export const memo = (c: any) => c
export const Suspense = (p: any) => p.children
export const StrictMode = Suspense

let ids = 0
export const useState = (v: any) => [typeof v === "function" ? v() : v, () => {}]
export const useReducer = (_r: any, v: any, init?: any) => [init ? init(v) : v, () => {}]
export const useEffect = () => {}
export const useLayoutEffect = () => {}
export const useInsertionEffect = () => {}
export const useImperativeHandle = () => {}
export const useRef = (v: any) => ({ current: v })
export const useMemo = (f: any) => f()
export const useCallback = (f: any) => f
export const useId = () => `:r${(ids++).toString(36)}:`
export const useSyncExternalStore = (_s: any, get: any, server?: any) => (server ? server() : get())
export const useTransition = () => [false, (f: any) => f()]
export const useDeferredValue = (v: any) => v
export const startTransition = (f: any) => f()
export const Children = { toArray: (c: any) => (Array.isArray(c) ? c.flat(Infinity) : c == null ? [] : [c]) }

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"])
const BOOL = new Set(["disabled", "checked", "hidden", "open", "selected", "required", "readonly", "multiple", "autofocus", "async", "defer", "novalidate", "inert", "allowfullscreen", "controls", "loop", "muted", "playsinline", "reversed"])
// React writes these SVG props in kebab case
const KEBAB = new Set([
  "strokeWidth", "strokeLinejoin", "strokeLinecap", "strokeDasharray", "strokeDashoffset", "strokeOpacity", "strokeMiterlimit",
  "fillOpacity", "fillRule", "clipRule", "clipPath", "fontSize", "fontWeight", "fontFamily", "fontStyle", "letterSpacing",
  "textAnchor", "dominantBaseline", "alignmentBaseline", "stopColor", "stopOpacity", "paintOrder", "vectorEffect", "pointerEvents",
  "textDecoration", "wordSpacing", "markerEnd", "markerStart", "markerMid", "shapeRendering", "colorInterpolationFilters",
  "floodColor", "floodOpacity", "lightingColor", "baselineShift", "textRendering", "imageRendering", "colorInterpolation",
  "enableBackground", "glyphOrientationVertical", "writingMode", "fontVariant", "fontStretch", "transformOrigin",
])
const RENAME: Record<string, string> = { className: "class", htmlFor: "for", xlinkHref: "xlink:href", xmlnsXlink: "xmlns:xlink", xmlSpace: "xml:space", tabIndex: "tabindex", readOnly: "readonly", autoFocus: "autofocus", autoComplete: "autocomplete", spellCheck: "spellcheck", crossOrigin: "crossorigin", srcSet: "srcset", inputMode: "inputmode", maxLength: "maxlength", colSpan: "colspan", rowSpan: "rowspan", contentEditable: "contenteditable", referrerPolicy: "referrerpolicy", fetchPriority: "fetchpriority", enterKeyHint: "enterkeyhint" }
const UNITLESS = new Set(["opacity", "zIndex", "flex", "flexGrow", "flexShrink", "fontWeight", "lineHeight", "order", "zoom", "fillOpacity", "strokeOpacity", "stopOpacity", "floodOpacity", "strokeWidth", "strokeMiterlimit", "gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd", "columnCount", "tabSize", "orphans", "widows", "scale", "aspectRatio", "animationIterationCount", "flexOrder"])

const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())

export function styleString(st: Record<string, any>): string {
  return Object.entries(st)
    .filter(([, v]) => v !== null && v !== undefined && v !== false && v !== "")
    .map(([k, v]) => {
      const name = k.startsWith("--") ? k : k.startsWith("Webkit") || k.startsWith("Moz") || k.startsWith("ms") ? "-" + kebab(k) : kebab(k)
      const val = typeof v === "number" && v !== 0 && !k.startsWith("--") && !UNITLESS.has(k) ? `${v}px` : String(v)
      return `${name}:${val}`
    })
    .join(";")
}

function attrs(p: Record<string, any>): string {
  let out = ""
  for (const [k, v] of Object.entries(p)) {
    if (k === "children" || k === "key" || k === "ref" || k === "dangerouslySetInnerHTML" || k === "suppressHydrationWarning" || k === "suppressContentEditableWarning") continue
    if (/^on[A-Z]/.test(k) || typeof v === "function") continue
    if (v === undefined || v === null) continue
    let name = RENAME[k] ?? (KEBAB.has(k) ? kebab(k) : k)
    if (k === "defaultValue") name = "value"
    if (k === "defaultChecked") name = "checked"
    if (k === "style" && typeof v === "object") { const s = styleString(v); if (s) out += ` style="${escAttr(s)}"`; continue }
    if (typeof v === "boolean") {
      if (name.startsWith("aria-") || name.startsWith("data-")) out += ` ${name}="${v}"`
      else if (v && (BOOL.has(name.toLowerCase()) || true)) out += ` ${name}=""`
      continue
    }
    out += ` ${name}="${escAttr(String(v))}"`
  }
  return out
}

export function render(n: any): string {
  if (n === null || n === undefined || n === false || n === true) return ""
  if (typeof n === "string") return escText(n)
  if (typeof n === "number" || typeof n === "bigint") return String(n)
  if (Array.isArray(n)) return n.map(render).join("")
  if (n && n.$raw !== undefined) return n.$raw
  if (!n || n.$el !== 1) return ""
  const { t, p } = n
  if (t === Fragment) return render(p.children)
  if (t && t[CTX]) {
    const prev = t._v
    t._v = p.value
    try { return render(p.children) } finally { t._v = prev }
  }
  if (typeof t === "function") return render(t(p))
  if (t && typeof t === "object" && typeof t.render === "function") return render(t.render(p, null))
  if (typeof t !== "string") return ""
  const inner = p.dangerouslySetInnerHTML ? String(p.dangerouslySetInnerHTML.__html ?? "") : render(p.children)
  if (VOID.has(t)) return `<${t}${attrs(p)}>`
  return `<${t}${attrs(p)}>${inner}</${t}>`
}
/** Markup that should go through untouched. */
export const raw = (html: string) => ({ $raw: html })

const React = { createElement, Fragment, createContext, useContext, use, forwardRef, memo, Suspense, StrictMode, useState, useReducer, useEffect, useLayoutEffect, useInsertionEffect, useImperativeHandle, useRef, useMemo, useCallback, useId, useSyncExternalStore, useTransition, useDeferredValue, startTransition, Children, isValidElement, cloneElement }
export default React
