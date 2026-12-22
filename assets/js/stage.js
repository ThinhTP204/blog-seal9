/*
 * The isometric stage of a lesson step, in plain JavaScript (a port of atlas's stage.tsx).
 * Entities, labels, bubbles and flow pills are drawn by StageKit (assets/js/stage-kit.js) as SVG
 * markup; this file places them, keeps one element per entity across steps, and animates with
 * GSAP: entrances on cue, walks along waypoints, packets along flows, a camera that leans in on
 * what the sentence is about and drifts back.
 *
 *   const stage = new Stage(container, lesson, { interactive, onTap, onSwipe, onManual })
 *   stage.update({ step, segments, activeSeg, runId, playing, rate, mode, insets, resetView })
 */
;(function () {
  const K = window.StageKit
  const { ES, iso, project, tc, flowColor, packetColor, boxOf, fitLayout, FS, union, waypoints, stepInMode, segmentForPos } = K
  gsap.registerPlugin(MotionPathPlugin)

  const NS = "http://www.w3.org/2000/svg"
  const DEF_INSETS = { top: 18, right: 18, bottom: 18, left: 18 }
  /** how far the camera may lean in on what is being talked about */
  const LEAN = 1.16
  const GRID = Array.from({ length: 31 }, (_, i) => (i - 15) * 2)
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const walker = (e) => e.kind === "person" || e.kind === "users"
  /** what counts as "this entity changed" between two steps: it gets a pulse when it does */
  const SIG = ["tag", "status", "label", "sub", "meter", "active", "carry", "variant", "open", "lamp", "beam", "locked", "text", "time", "display", "show", "count", "wrist", "badge", "on"]
  const sig = (c) => JSON.stringify(SIG.map((k) => (c[k] === undefined ? null : c[k])))
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
  const f1 = (n) => n.toFixed(1)

  /** The lesson's floor: every place anything stands, with a margin, in floor units. */
  function floorOf(lesson) {
    const xs = [], ys = []
    const add = (p) => { if (p && typeof p[0] === "number" && typeof p[1] === "number") { xs.push(p[0]); ys.push(p[1]) } }
    Object.values(lesson.cast).forEach((c) => add(c.at))
    lesson.steps.forEach((s) => Object.values(s.set || {}).forEach((c) => add(c && c.at)))
    if (!xs.length) return null
    return { x0: Math.floor(Math.min(...xs) - 1.8), x1: Math.ceil(Math.max(...xs) + 1.8), y0: Math.floor(Math.min(...ys) - 1.8), y1: Math.ceil(Math.max(...ys) + 1.8) }
  }

  /** The room: a raised floor slab under everything the lesson places, with a faint tile grid. */
  function floorSvg(f) {
    const T = 12
    const a = iso(f.x0, f.y0), b = iso(f.x1, f.y0), c = iso(f.x1, f.y1), d = iso(f.x0, f.y1)
    const pts = (p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
    let lines = ""
    for (let x = f.x0 + 1; x < f.x1; x++) { const p = iso(x, f.y0), q = iso(x, f.y1); lines += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"></line>` }
    for (let y = f.y0 + 1; y < f.y1; y++) { const p = iso(f.x0, y), q = iso(f.x1, y); lines += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"></line>` }
    return `<g>
      <polygon points="${pts([d, c, [c[0], c[1] + T], [d[0], d[1] + T]])}" style="fill:var(--floor-l);stroke:var(--floor-edge)" stroke-width="1"></polygon>
      <polygon points="${pts([c, b, [b[0], b[1] + T], [c[0], c[1] + T]])}" style="fill:var(--floor-r);stroke:var(--floor-edge)" stroke-width="1"></polygon>
      <polygon points="${pts([a, b, c, d])}" style="fill:var(--floor-t);stroke:var(--floor-edge)" stroke-width="1.2"></polygon>
      <g style="stroke:var(--floor-grid)" stroke-width="1">${lines}</g></g>`
  }

  function gridSvg() {
    let s = ""
    for (const g of GRID) {
      const [ax, ay] = iso(g, -30), [bx, by] = iso(g, 30), [cx, cy] = iso(-30, g), [dx, dy] = iso(30, g)
      s += `<g><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"></line><line x1="${cx}" y1="${cy}" x2="${dx}" y2="${dy}"></line></g>`
    }
    return s
  }

  function g(cls, attrs) {
    const e = document.createElementNS(NS, "g")
    if (cls) e.setAttribute("class", cls)
    for (const k in attrs || {}) e.setAttribute(k, attrs[k])
    return e
  }

  class Stage {
    constructor(host, lesson, opts) {
      this.lesson = lesson
      this.opts = opts || {}
      this.p = {}
      this.prev = {}
      this.bodies = new Map()
      this.notes = new Map()
      this.bodyHtml = new Map()
      this.noteHtml = new Map()
      this.visible = new Set()
      this.lastPlaced = new Map()
      this.lastSig = new Map()
      this.revealed = new Set()
      this.prevStep = -1
      this.first = true
      this.settled = false
      this.cam = { x: 0, y: 0, w: 1000, h: 560 }
      this.drift = { x: 0, y: 0, z: 0 }
      this.shot = { mode: "base", at: 0, target: null }
      this.manual = false
      this.flowCtx = null
      this.size = { w: 900, h: 540 }
      this.measured = false
      this.back = null
      this.heldAtPause = null
      this.flowKey = ""
      this.decoKey = ""
      this.floor = floorOf(lesson)

      const ids = new Set(Object.keys(lesson.cast))
      lesson.steps.forEach((s) => s.show.forEach((id) => ids.add(id)))
      this.castIds = [...ids]

      const svg = (this.svg = document.createElementNS(NS, "svg"))
      svg.setAttribute("class", `stage-svg absolute inset-0 size-full select-none${this.opts.interactive ? " is-grab" : ""}`)
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet")
      svg.setAttribute("role", "img")
      svg.setAttribute("viewBox", "0 0 900 540")
      svg.innerHTML = `<defs>
          <radialGradient id="grid-fade"><stop offset="0.3" stop-color="#fff" stop-opacity="1"></stop><stop offset="1" stop-color="#fff" stop-opacity="0"></stop></radialGradient>
          <mask id="grid-mask"><rect x="-2200" y="-1400" width="4400" height="2800" fill="url(#grid-fade)"></rect></mask>
          <linearGradient id="holo" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#7ff0e0"></stop><stop offset="0.5" stop-color="#a78bfa"></stop><stop offset="1" stop-color="#f9a8d4"></stop></linearGradient>
        </defs>
        <g mask="url(#grid-mask)" stroke="var(--stage-dot)" stroke-width="1.1">${gridSvg()}</g>
        ${this.floor ? floorSvg(this.floor) : ""}`
      this.zonesG = g("", {}); this.linksG = g("", {}); this.flowsG = g("", {})
      this.bodiesG = g("", {}); this.notesG = g("", {}); this.flowLabelsG = g("", {})
      for (const l of [this.zonesG, this.linksG, this.flowsG, this.bodiesG, this.notesG, this.flowLabelsG]) svg.appendChild(l)
      host.prepend(svg)

      this.apply = this.apply.bind(this)
      // a slow breath of the camera while the lesson plays
      this.driftTween = gsap.to(this.drift, { x: 6, y: -4, z: 0.012, duration: 7, ease: "sine.inOut", yoyo: true, repeat: -1, paused: true, onUpdate: this.apply })

      // nothing is revealed until the real size is known: the layout (and what fits) depends on it
      const take = (width, height) => {
        if (width > 0 && height > 0) {
          const w = Math.round(width / 4) * 4, h = Math.round(height / 4) * 4
          if (w !== this.size.w || h !== this.size.h || !this.measured) { this.size = { w, h }; this.measured = true; if (this.p.lesson !== undefined || this.p.step !== undefined) this.update({}) }
        }
      }
      const r = svg.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) { this.size = { w: Math.round(r.width / 4) * 4, h: Math.round(r.height / 4) * 4 }; this.measured = true }
      this.ro = new ResizeObserver(([e]) => take(e.contentRect.width, e.contentRect.height))
      this.ro.observe(svg)
      setTimeout(() => { this.settled = true }, 400)
      if (this.opts.interactive) this.pointer()
    }

    // ——— camera ———
    apply() {
      const c = this.cam, d = this.drift
      const k = 1 - d.z
      const w = c.w * k, h = c.h * k
      this.svg.setAttribute("viewBox", `${(c.x + (c.w - w) / 2 + (d.x * c.w) / 1000).toFixed(2)} ${(c.y + (c.h - h) / 2 + (d.y * c.h) / 1000).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`)
    }
    moveCam(f, duration, kind = "base") {
      this.shot = { mode: kind, at: performance.now(), target: f }
      gsap.to(this.cam, { ...f, duration, ease: "sine.inOut", overwrite: "auto", onUpdate: this.apply })
    }
    similar(a, b) { return !!b && Math.abs(a.w - b.w) / b.w < 0.05 && Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) < b.w * 0.04 }

    // ——— layout of the step: where everything goes, what the camera frames ———
    makePlan() {
      const { lesson } = this
      const { step, segments } = this.p
      const S = this.S
      const ins = this.p.insets || DEF_INSETS
      const size = this.size
      const segOf = (cue) => (cue && S.cuePos && S.cuePos[cue] !== undefined ? segmentForPos(segments, S.cuePos[cue]) : 0)
      const avail = { w: Math.max(160, size.w - ins.left - ins.right), h: Math.max(140, size.h - ins.top - ins.bottom) }
      const { L, s, ts, content, fit: fitScale } = fitLayout(lesson, step, S, avail)
      const frameAt = (sc, cx, cy) => ({ w: size.w / sc, h: size.h / sc, x: cx - (ins.left + avail.w / 2) / sc, y: cy - (ins.top + avail.h / 2) / sc })
      const frame = frameAt(s, (content.x0 + content.x1) / 2, (content.y0 + content.y1) / 2)

      const ents = L.ents.map((e) => {
        const set = (S.set && S.set[e.id]) || {}
        const enterAt = segOf(set.cue)
        return {
          ...e,
          from: set.from ? project(set.from) : undefined,
          via: waypoints(set.via).map((p) => project(p)),
          enterAt,
          sayAt: set.sayCue ? Math.max(enterAt, segOf(set.sayCue)) : enterAt,
          endAt: set.cueEnd ? Math.max(enterAt, segOf(set.cueEnd)) : undefined,
        }
      })
      ents.sort((a, b) => a.pos[1] - b.pos[1])
      const byId = new Map(ents.map((e) => [e.id, e]))
      const flows = L.flows.map((f) => ({ ...f, at: segOf(f.cue), key: `${step}-${f.index}` }))

      const anchor = (e) => [e.pos[0], e.pos[1] - Math.min(e.box.h, 60) * 0.5 * ES]
      const links = []
      for (const l of S.links || []) {
        let from, to, dashed = true
        if (typeof l === "string") {
          from = [...byId.keys()].find((id) => l.startsWith(id + "-") && byId.has(l.slice(id.length + 1)))
          to = from && l.slice(from.length + 1)
        } else if (l && typeof l === "object") { from = l.from; to = l.to; dashed = l.dashed !== false }
        const A = from ? byId.get(from) : undefined, B = to ? byId.get(to) : undefined
        if (A && B) links.push({ a: anchor(A), b: anchor(B), dashed })
      }

      const rectsOf = (e) => [e.rects.body, e.rects.label, e.rects.head, e.rects.say].filter(Boolean)
      /** who the sentence k is about: what enters, speaks or starts moving data then */
      const focusIds = (k) => {
        const ids = new Set()
        if (k <= 0) return ids
        for (const e of ents) if (e.enterAt === k || (e.sayAt === k && e.cfg.say)) ids.add(e.id)
        for (const f of flows) if (f.at === k) f.path.forEach((id) => byId.has(id) && ids.add(id))
        return ids
      }
      /** a closer shot on them, never cropping them, never leaving the scene */
      const focusAt = (k) => {
        const ids = focusIds(k)
        const rs = []
        ids.forEach((id) => rs.push(...rectsOf(byId.get(id))))
        for (const f of flows) if (f.at === k && f.labelRect && !f.labelBrief) rs.push(f.labelRect)
        const F = union(rs)
        if (!F) return null
        const sf = Math.min(s * LEAN, fitScale(F, 80, 70))
        if (sf < s * 1.05) return null
        const vw = avail.w / sf, vh = avail.h / sf, m = 18 / sf
        const cw = content.x1 - content.x0, ch = content.y1 - content.y0
        const cx = cw + 2 * m <= vw ? (content.x0 + content.x1) / 2 : clamp((F.x0 + F.x1) / 2, content.x0 + vw / 2 - m, content.x1 - vw / 2 + m)
        const cy = ch + 2 * m <= vh ? (content.y0 + content.y1) / 2 : clamp((F.y0 + F.y1) / 2, content.y0 + vh / 2 - m, content.y1 - vh / 2 + m)
        return frameAt(sf, cx, cy)
      }
      return { ents, byId, flows, links, frame, focusAt, focusIds, ts, scale: s }
    }

    // ——— the markup: one element per entity kept across steps; flows, zones and links per step ———
    draw(stepChanged) {
      const { lesson, plan } = this
      const { step, mode } = this.p
      const S = this.S
      const ts = plan.ts

      // zones and links: per step; on a resize they come back as they were (already shown)
      const decoKey = `${step}|${mode || ""}|${this.p.runId}`
      const shown = decoKey === this.decoKey ? 1 : 0
      this.decoKey = decoKey
      let zs = ""
      for (const z of S.zones || []) {
        const tone = z.tone || "slate"
        const c = [iso(z.from[0], z.from[1]), iso(z.to[0], z.from[1]), iso(z.to[0], z.to[1]), iso(z.from[0], z.to[1])]
        const lx = (c[0][0] + c[3][0]) / 2, ly = (c[0][1] + c[3][1]) / 2
        zs += `<g class="zone" opacity="${shown}"><polygon points="${c.map((p) => p.join(",")).join(" ")}" style="fill:${tc(tone, "top")};stroke:${tc(tone, "line")}" fill-opacity="0.4" stroke-width="${1.4 * ts}" stroke-dasharray="${6 * ts} ${5 * ts}"></polygon>`
        if (z.label) zs += `<text transform="translate(${lx},${ly}) rotate(-30)" text-anchor="middle" dy="${-8 * ts}" font-size="${FS.zone * ts}" font-weight="800" letter-spacing="0.06em" style="fill:${tc(tone, "ink")}">${esc(z.label.toUpperCase())}</text>`
        zs += `</g>`
      }
      this.zonesG.innerHTML = zs
      this.linksG.innerHTML = plan.links.map(({ a, b, dashed }) => `<line class="link" opacity="${shown}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" style="stroke:var(--muted-foreground)" stroke-width="${1.4 * ts}"${dashed ? ` stroke-dasharray="${5 * ts} ${4.5 * ts}"` : ""}></line>`).join("")

      // flows: rebuilt when the step (or its mode) changes; a resize only moves their lines
      const flowKey = `${step}|${mode || ""}`
      if (flowKey !== this.flowKey || stepChanged) {
        this.flowKey = flowKey
        this.flowsG.innerHTML = plan.flows.map((f) => {
          const col = flowColor(f.kind), backCol = flowColor(f.backKind || "resp"), w = ts
          const dash = f.kind === "fail" ? `${6 * w} ${5 * w}` : ""
          let s = `<g data-flow="${f.key}" opacity="0">`
          s += `<path class="flow-halo" d="${f.d}" fill="none" style="stroke:${col}" stroke-opacity="0.14" stroke-width="${7 * w}" stroke-linecap="round"></path>`
          s += `<path class="flow-line flow-fwd" data-dash="${dash}" d="${f.d}" fill="none" style="stroke:${col}" stroke-width="${2 * w}" stroke-linecap="round"></path>`
          if (f.backD) s += `<path class="flow-line flow-back" d="${f.backD}" fill="none" style="stroke:${backCol}" stroke-width="${2 * w}" stroke-linecap="round"></path>`
          for (const j of [0, 1]) s += `<circle class="packet" data-j="${j}" r="${5.5 * w}" fill="${packetColor(f.kind)}" stroke="#fff" stroke-width="${1.75 * w}" opacity="0"></circle>`
          if (f.backD) s += `<circle class="packet" data-j="0" data-back="1" r="${5.5 * w}" fill="${packetColor(f.backKind || "resp")}" stroke="#fff" stroke-width="${1.75 * w}" opacity="0"></circle>`
          return s + `</g>`
        }).join("")
        this.flowLabelsG.innerHTML = plan.flows.map((f) => {
          let s = `<g data-flowlabel="${f.key}">`
          if (f.label && f.labelAt) s += `<g class="${f.labelBrief ? "flow-label is-brief" : "flow-label"}" opacity="0" transform="translate(${f1(f.labelAt[0])},${f1(f.labelAt[1])})">${K.flowPill({ text: f.label, color: flowColor(f.kind), ts })}</g>`
          if (f.backLabel && f.backLabelAt) s += `<g class="${f.backLabelBrief ? "flow-label is-brief" : "flow-label"}" opacity="0" transform="translate(${f1(f.backLabelAt[0])},${f1(f.backLabelAt[1])})">${K.flowPill({ text: f.backLabel, color: flowColor(f.backKind || "resp"), ts })}</g>`
          return s + `</g>`
        }).join("")
      } else {
        for (const f of plan.flows) {
          const grp = this.flowsG.querySelector(`[data-flow="${f.key}"]`)
          if (!grp) continue
          grp.querySelectorAll(".flow-fwd, .flow-halo").forEach((p) => p.setAttribute("d", f.d))
          if (f.backD) grp.querySelector(".flow-back")?.setAttribute("d", f.backD)
          const labs = this.flowLabelsG.querySelector(`[data-flowlabel="${f.key}"]`)?.querySelectorAll(".flow-label") || []
          if (labs[0] && f.labelAt) labs[0].setAttribute("transform", `translate(${f1(f.labelAt[0])},${f1(f.labelAt[1])})`)
          if (labs[1] && f.backLabelAt) labs[1].setAttribute("transform", `translate(${f1(f.backLabelAt[0])},${f1(f.backLabelAt[1])})`)
        }
      }

      // entity bodies and their notes, back to front
      for (const e of plan.ents) this.lastPlaced.set(e.id, e)
      const order = [...this.castIds.filter((id) => !plan.byId.has(id)), ...plan.ents.map((e) => e.id)]
      for (const id of order) {
        const p = plan.byId.get(id) || this.lastPlaced.get(id)
        const cfg = (p && p.cfg) || lesson.cast[id]
        if (!cfg) continue
        const box = (p && p.box) || boxOf(cfg)
        let b = this.bodies.get(id)
        if (!b) {
          b = g("", { opacity: 0 })
          b.appendChild(g("ent-body", { transform: `scale(${ES})` }))
          this.bodies.set(id, b)
        }
        const html = K.entityBody({ id, e: cfg, b: box })
        if (this.bodyHtml.get(id) !== html) { b.firstChild.innerHTML = html; this.bodyHtml.set(id, html) }
        this.bodiesG.appendChild(b)
        if (!p) continue
        let a = this.notes.get(id)
        if (!a) { a = g("ann", { opacity: 0 }); this.notes.set(id, a) }
        const an = p.annot
        let nh = ""
        if (an.label) nh += `<g class="ann-label" transform="translate(${f1(p.labelOff[0])},${f1(p.labelOff[1])})">${K.nameLabel({ e: p.cfg, a: an.label, ts })}</g>`
        if (an.head) nh += `<g class="ann-head"${p.headBrief ? ' data-brief=""' : ""} opacity="0"><g transform="translate(${f1(p.headOff[0])},${f1(p.headOff[1])})">${K.headStack({ e: p.cfg, a: an.head, ts })}</g></g>`
        if (an.say) nh += `<g class="ann-say"${p.sayBrief ? ' data-brief=""' : ""} opacity="0"><g transform="translate(${f1(p.sayOff[0])},${f1(p.sayOff[1])})">${K.sayBubble({ e: p.cfg, a: an.say, ts })}</g></g>`
        if (this.noteHtml.get(id) !== nh) {
          // keep how far the tag and bubble had faded in, as React keeps the elements
          const keep = {}
          for (const k of ["ann-head", "ann-say"]) { const o = a.querySelector("." + k); if (o) keep[k] = { opacity: gsap.getProperty(o, "opacity"), y: gsap.getProperty(o, "y") } }
          if (!stepChanged) for (const k of ["ann-head", "ann-say"]) { const o = a.querySelector("." + k); if (o) gsap.killTweensOf(o) }
          a.innerHTML = nh
          this.noteHtml.set(id, nh)
          if (!stepChanged) for (const k in keep) { const o = a.querySelector("." + k); if (o) gsap.set(o, keep[k]) }
        }
        this.notesG.appendChild(a)
      }
      this.svg.setAttribute("aria-label", S.title || "")
    }

    // ——— entrances ———
    segStart(k) { const s = this.p.segments; return (s[Math.max(0, Math.min(s.length - 1, k))] || {}).start || 0 }
    walkTime(e, dist) {
      const segs = this.p.segments, rate = this.p.rate || 1
      if (e.endAt !== undefined) {
        const span = e.endAt > e.enterAt ? this.segStart(e.endAt) - this.segStart(e.enterAt) : (((segs[e.enterAt] || {}).end || 0) - ((segs[e.enterAt] || {}).start || 0)) * 0.7
        if (span > 0) return clamp(span / rate, 1.2, 9)
      }
      return clamp(dist / (190 * this.plan.ts), walker(e.cfg) ? 1.1 : 0.9, walker(e.cfg) ? 3.2 : 1.6)
    }
    walkClass(b, on) { const x = b.querySelector(".ent-body"); if (x) x.classList.toggle("is-walking", on) }

    /** Move an entity along points (screen coords) with its notes, walking if it is a person. */
    travel(e, b, a, pts, delay, fadeIn) {
      const dist = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)
      const dur = this.walkTime(e, dist)
      const targets = a ? [b, a] : [b]
      const walks = walker(e.cfg) && dist > 12
      if (fadeIn) gsap.to(targets, { opacity: 1, duration: 0.35, delay })
      gsap.to(targets, {
        motionPath: { path: pts.map(([x, y]) => ({ x, y })), curviness: pts.length > 2 ? 0.6 : 0 },
        duration: dur, delay, ease: walks ? "power1.inOut" : "power2.inOut", overwrite: "auto",
        onStart: () => { if (walks) this.walkClass(b, true) },
        onComplete: () => this.walkClass(b, false),
        onInterrupt: () => this.walkClass(b, false),
      })
      return dur
    }

    reveal(upTo, baseDelay) {
      const plan = this.plan
      const all = upTo === Infinity
      let k = 0
      for (const e of plan.ents) {
        const b = this.bodies.get(e.id), a = this.notes.get(e.id)
        if (!b) continue
        const targets = a ? [b, a] : [b]
        if (e.enterAt <= upTo && !this.revealed.has(e.id)) {
          this.revealed.add(e.id)
          const d = baseDelay + (all ? k++ * 0.05 : e.cfg.delay || 0)
          this.visible.add(e.id)
          let arrive = 0.6
          if (!all && (e.from || e.via.length)) {
            const start = e.from || [Number(gsap.getProperty(b, "x")), Number(gsap.getProperty(b, "y"))]
            arrive = this.travel(e, b, a, [start, ...e.via, e.pos], d, true)
          } else {
            gsap.to(targets, { x: e.pos[0], y: e.pos[1], opacity: 1, duration: 0.6, delay: d, ease: "back.out(1.5)", overwrite: "auto" })
          }
          const head = a && a.querySelector(".ann-head")
          if (head && !(all && e.headBrief)) {
            const tl = gsap.timeline({ delay: d + (all ? 0.3 : Math.min(arrive, 1.2)) }).to(head, { opacity: 1, y: 0, duration: 0.35 })
            if (e.headBrief) tl.to(head, { opacity: 0, duration: 0.5 }, "+=4")
          }
          const late = b.querySelectorAll(".st-late"), early = b.querySelectorAll(".st-early")
          if (late.length) gsap.to(late, { opacity: 1, duration: all ? 0 : 0.4, delay: all ? 0 : d + (e.cfg.delay || 0) })
          if (early.length) gsap.to(early, { opacity: 0, duration: all ? 0 : 0.3, delay: all ? 0 : d + (e.cfg.delay || 0) })
          if (e.cfg.drop && !all) gsap.to(targets, { y: e.pos[1] + 46, opacity: 0, duration: 0.7, ease: "power2.in", delay: d + Math.max(arrive, e.cfg.delay === undefined ? 2.6 : e.cfg.delay) })
        }
        if (e.sayAt <= upTo && !this.revealed.has(`say:${e.id}`)) {
          this.revealed.add(`say:${e.id}`)
          const say = a && a.querySelector(".ann-say")
          if (say && !(all && e.sayBrief)) {
            // the newest speaker is the loud one; earlier bubbles step back
            if (!all) this.notes.forEach((o, id) => { if (id !== e.id && this.revealed.has(`say:${id}`)) { const s = o.querySelector(".ann-say"); if (s) gsap.to(s, { opacity: 0.45, duration: 0.4 }) } })
            const tl = gsap.timeline({ delay: baseDelay + (e.sayAt === e.enterAt ? 0.6 : 0.1) }).fromTo(say, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2.2)" })
            if (e.sayBrief) tl.to(say, { opacity: 0, duration: 0.5 }, "+=4.5")
          }
        }
      }
      if (!this.flowCtx) return
      this.flowCtx.add(() => {
        plan.flows.forEach((f, i) => {
          if (f.at > upTo || this.revealed.has(`flow:${f.key}`)) return
          this.revealed.add(`flow:${f.key}`)
          const grp = this.svg.querySelector(`[data-flow="${f.key}"]`)
          const labels = this.svg.querySelector(`[data-flowlabel="${f.key}"]`)
          if (!grp) return
          const d = baseDelay + (all ? 0.4 + i * 0.12 : 0.25 + (f.delay || 0))
          gsap.set(grp, { opacity: 1 })
          grp.querySelectorAll(".flow-line").forEach((p) => {
            const L = p.getTotalLength()
            gsap.fromTo(p, { strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, {
              strokeDashoffset: 0, duration: 0.7, delay: d, ease: "power2.out",
              onComplete: () => { p.style.strokeDasharray = p.dataset.dash || "" },
            })
          })
          if (labels) labels.querySelectorAll(".flow-label").forEach((lab) => {
            // a label with no free spot only shows while its flow is being talked about, never in the still scene
            const brief = lab.classList.contains("is-brief")
            if (brief && all) gsap.set(lab, { opacity: 0 })
            else if (brief) gsap.timeline({ delay: d + 0.5 }).fromTo(lab, { opacity: 0 }, { opacity: 1, duration: 0.3 }).to(lab, { opacity: 0, duration: 0.5 }, "+=3.6")
            else gsap.fromTo(lab, { opacity: 0 }, { opacity: 1, duration: 0.35, delay: d + 0.5 })
          })
          const speed = 140 * plan.ts * ((f.rate === undefined ? 0.5 : f.rate) / 0.5) * (f.speed || 1)
          const dur = Math.max(1.1, f.len / speed)
          grp.querySelectorAll(".packet").forEach((c) => {
            const pathEl = grp.querySelector(c.dataset.back ? ".flow-back" : ".flow-fwd")
            if (!pathEl) return
            const j = Number(c.dataset.j)
            gsap.set(c, { opacity: 0 })
            gsap.to(c, {
              motionPath: { path: pathEl, align: pathEl, alignOrigin: [0.5, 0.5] },
              duration: dur, ease: "none", repeat: -1,
              delay: d + 0.6 + ((f.offset || 0) + j / 2 + (c.dataset.back ? 0.25 : 0)) * dur,
              onStart: () => { gsap.set(c, { opacity: 1 }) },
            })
          })
        })
      })
    }

    ring(ids) {
      this.bodies.forEach((b, id) => {
        const r = b.querySelector(".ent-focus")
        if (r) gsap.to(r, { opacity: ids.has(id) && this.visible.has(id) ? 1 : 0, duration: 0.4, overwrite: "auto" })
      })
    }

    /** step change or replay: move what stays, hide what is about to enter, reframe the camera */
    stepEffect() {
      const { plan } = this
      const { step, activeSeg } = this.p
      const replay = this.prevStep === step
      this.prevStep = step
      this.revealed = new Set()
      if (this.flowCtx) this.flowCtx.revert()
      this.flowCtx = gsap.context(() => {}, this.svg)
      this.ring(new Set())

      const shown = new Set(plan.ents.map((e) => e.id))
      for (const id of this.castIds) {
        const b = this.bodies.get(id), a = this.notes.get(id)
        if (!b || shown.has(id)) continue
        const t = a ? [b, a] : [b]
        if (this.visible.has(id)) gsap.to(t, { opacity: 0, duration: 0.35, overwrite: "auto" })
        else gsap.set(t, { opacity: 0 })
        this.visible.delete(id)
      }
      for (const e of plan.ents) {
        const b = this.bodies.get(e.id), a = this.notes.get(e.id)
        if (!b) continue
        const t = a ? [b, a] : [b]
        const was = this.visible.has(e.id)
        const head = a && a.querySelector(".ann-head"), say = a && a.querySelector(".ann-say")
        if (head) gsap.set(head, { opacity: 0, y: 6 })
        if (say) gsap.set(say, { opacity: 0 })
        const changed = this.lastSig.get(e.id) !== sig(e.cfg)
        this.lastSig.set(e.id, sig(e.cfg))
        if (was && !(replay && e.enterAt > 0)) {
          // already on stage: walk or glide to the new spot now, or at its cue
          if (e.enterAt === 0) {
            this.revealed.add(e.id)
            const cur = [Number(gsap.getProperty(b, "x")), Number(gsap.getProperty(b, "y"))]
            const moved = Math.hypot(cur[0] - e.pos[0], cur[1] - e.pos[1]) > 2
            const arrive = moved ? this.travel(e, b, a, [cur, ...e.via, e.pos], 0, false) : 0
            gsap.to(t, { opacity: 1, duration: 0.3 })
            if (head && !e.headBrief) gsap.to(head, { opacity: 1, y: 0, duration: 0.3, delay: Math.min(arrive, 1.2) + 0.1 })
            const pulse = b.querySelector(".ent-pulse"), ring0 = pulse && pulse.querySelector("ellipse")
            if (changed && !replay && pulse && ring0) {
              // a ring that widens and fades: radius animated directly, no transform origin to drift
              const rx = Number(ring0.dataset.rx), ry = Number(ring0.dataset.ry)
              gsap.timeline({ delay: Math.min(arrive, 1.2) + 0.15 })
                .set(pulse, { opacity: 0.9 })
                .fromTo(ring0, { attr: { rx: rx * 0.7, ry: ry * 0.7 } }, { attr: { rx: rx * 1.4, ry: ry * 1.4 }, duration: 1.1, ease: "power2.out" })
                .to(pulse, { opacity: 0, duration: 1.1, ease: "power2.out" }, "<")
            }
          }
        } else {
          const start = e.from || [e.pos[0], e.pos[1] - 28]
          gsap.set(t, { x: start[0], y: start[1], opacity: 0 })
          this.visible.delete(e.id)
        }
      }
      const deco = this.svg.querySelectorAll(".zone, .link")
      if (deco.length) gsap.fromTo(deco, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.3 })
      if (!this.manual) this.moveCam(plan.frame, this.first ? 0 : replay ? 0.8 : 1.3)
      this.first = false
      this.reveal(activeSeg, 0.45)
    }

    /** Camera director: lean in on what the sentence is about, hold a shot at least a couple of seconds, drift back after a quiet spell. */
    director() {
      const { activeSeg, segments } = this.p
      const plan = this.plan
      if (activeSeg === Infinity) { this.ring(new Set()); return }
      if (activeSeg < 0) return
      const ids = plan.focusIds(activeSeg)
      if (ids.size) this.ring(ids)
      if (this.manual) return
      const f = segments[activeSeg] && segments[activeSeg].kind === "body" ? plan.focusAt(activeSeg) : null
      const now = performance.now()
      if (f) {
        if (this.shot.mode === "focus" && now - this.shot.at < 2200) return
        if (this.similar(f, this.shot.target)) return
        this.moveCam(f, 1.8, "focus")
        const returnLater = () => {
          this.back = setTimeout(() => {
            if (!this.p.playing) return returnLater()
            if (!this.manual && this.shot.target === f) this.moveCam(this.plan.frame, 2.2)
          }, 6000)
        }
        if (this.back) clearTimeout(this.back)
        if (!this.p.holdFocus) returnLater()
      }
    }

    /** The scene moves only while the narration plays: paused mid-step, every tween holds; not started, entrances finish and packets park along their lines. */
    holdEffect() {
      const { playing, activeSeg } = this.p
      const live = activeSeg !== Infinity
      if (playing && live) this.driftTween.resume()
      else this.driftTween.pause()
      this.svg.classList.toggle("is-frozen", !playing)
      const tweens = gsap.getTweensOf([this.cam, ...this.svg.querySelectorAll("g, path, circle")])
      if (playing) {
        this.heldAtPause = null
        tweens.forEach((t) => t.paused() && t.resume())
        return
      }
      if (live && !this.heldAtPause) {
        this.heldAtPause = new Set(tweens)
        tweens.forEach((t) => t.pause())
        return
      }
      tweens.forEach((t) => {
        if (this.heldAtPause && this.heldAtPause.has(t)) return
        if (t.repeat() === -1) {
          const c = t.targets()[0]
          if (!live && c && c.classList && c.classList.contains("packet")) {
            const j = Number(c.dataset.j || 0) + (c.dataset.back ? 0.5 : 0)
            t.time(t.duration() * (0.3 + j * 0.45))
            gsap.set(c, { opacity: 1 })
          }
        } else t.progress(1)
        t.pause()
      })
    }

    /** New props; runs what React's effects would, in the same order. */
    update(next) {
      const prev = this.p
      const p = (this.p = { ...prev, ...next })
      if (p.step === undefined) return
      this.S = stepInMode(this.lesson.steps[p.step], p.mode || null)
      const ins = p.insets || DEF_INSETS
      const insKey = `${ins.top},${ins.right},${ins.bottom},${ins.left}`
      const planKey = [p.step, p.mode, this.size.w, this.size.h, insKey].join("|")
      const planChanged = planKey !== this.planKey || p.segments !== this.planSegs
      const stepChanged = p.step !== this.drawnStep || p.mode !== this.drawnMode || p.runId !== this.drawnRun
      if (planChanged || !this.plan) { this.plan = this.makePlan(); this.planKey = planKey; this.planSegs = p.segments }
      if (planChanged || stepChanged) this.draw(stepChanged)
      this.drawnStep = p.step; this.drawnMode = p.mode; this.drawnRun = p.runId

      const was = this.prev
      const sizeKey = `${this.size.w}x${this.size.h}|${insKey}`
      if (this.measured && (!this.ran || was.step !== p.step || was.runId !== p.runId || was.mode !== p.mode || was.measured !== this.measured)) this.stepEffect()
      else if (this.measured && was.activeSeg !== p.activeSeg) this.reveal(p.activeSeg, 0)
      this.ran = this.measured
      // resized while showing the whole scene: re-sync the tags and bubbles that now have (or lost) a free spot
      if (planChanged && was.planKey && was.step === p.step && was.mode === p.mode && was.runId === p.runId && this.measured && p.activeSeg === Infinity) {
        for (const e of this.plan.ents) {
          const a = this.notes.get(e.id)
          if (!a || !this.revealed.has(e.id)) continue
          const head = a.querySelector(".ann-head"), say = a.querySelector(".ann-say")
          if (head) { gsap.killTweensOf(head); gsap.set(head, { opacity: e.headBrief ? 0 : 1, y: 0 }) }
          if (say && this.revealed.has(`say:${e.id}`)) { gsap.killTweensOf(say); gsap.set(say, { opacity: e.sayBrief ? 0 : 1, y: 0 }) }
        }
      }
      if (was.activeSeg !== p.activeSeg || planChanged) this.director()
      if (was.sizeKey !== sizeKey && !this.manual) this.moveCam(this.plan.frame, this.settled ? 0.4 : 0)
      if (p.resetView && p.resetView !== was.resetView) { this.manual = false; this.opts.onManual && this.opts.onManual(false); this.moveCam(this.plan.frame, 0.9) }
      if (was.step !== p.step && this.manual) { this.manual = false; this.opts.onManual && this.opts.onManual(false) }
      if (was.playing !== p.playing || was.activeSeg !== p.activeSeg || was.step !== p.step || was.runId !== p.runId || planChanged) this.holdEffect()
      this.prev = { step: p.step, runId: p.runId, mode: p.mode, measured: this.measured, activeSeg: p.activeSeg, playing: p.playing, resetView: p.resetView, sizeKey, planKey }
    }

    // ——— pointer: tap toggles, drag pans, wheel zooms, a swipe on touch changes step ———
    setManual() {
      if (!this.manual) { this.manual = true; this.opts.onManual && this.opts.onManual(true) }
      gsap.killTweensOf(this.cam)
    }
    pointer() {
      const svg = this.svg
      let drag = null
      svg.addEventListener("wheel", (ev) => {
        ev.preventDefault()
        this.setManual()
        const r = svg.getBoundingClientRect(), c = this.cam
        const f = clamp(Math.exp(ev.deltaY * 0.0016), 0.8, 1.25)
        const w = clamp(c.w * f, this.plan.frame.w * 0.35, this.plan.frame.w * 2.4), k = w / c.w
        const px = (ev.clientX - r.left) / r.width, py = (ev.clientY - r.top) / r.height
        const wx = c.x + px * c.w, wy = c.y + py * c.h
        this.cam = { w, h: c.h * k, x: wx - px * w, y: wy - py * c.h * k }
        this.apply()
      }, { passive: false })
      svg.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return
        drag = { x: ev.clientX, y: ev.clientY, cam: { ...this.cam }, moved: false, touch: ev.pointerType !== "mouse" }
      })
      svg.addEventListener("pointermove", (ev) => {
        const d = drag
        if (!d) return
        const dx = ev.clientX - d.x, dy = ev.clientY - d.y
        if (!d.moved && Math.hypot(dx, dy) < 5) return
        if (d.touch) { d.moved = true; return }
        if (!d.moved) { d.moved = true; svg.setPointerCapture(ev.pointerId); svg.classList.add("is-dragging") }
        this.setManual()
        const r = svg.getBoundingClientRect()
        this.cam = { ...d.cam, x: d.cam.x - (dx / r.width) * d.cam.w, y: d.cam.y - (dy / r.height) * d.cam.h }
        this.apply()
      })
      svg.addEventListener("pointerup", (ev) => {
        const d = drag
        drag = null
        svg.classList.remove("is-dragging")
        if (!d) return
        const dx = ev.clientX - d.x, dy = ev.clientY - d.y
        if (d.touch && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) this.opts.onSwipe && this.opts.onSwipe(dx < 0 ? 1 : -1)
        else if (!d.moved) this.opts.onTap && this.opts.onTap()
      })
      svg.addEventListener("pointercancel", () => { drag = null; svg.classList.remove("is-dragging") })
      svg.addEventListener("dblclick", () => { if (this.manual) { this.manual = false; this.opts.onManual && this.opts.onManual(false); this.moveCam(this.plan.frame, 0.9) } })
    }
  }

  window.Stage = Stage
})()
