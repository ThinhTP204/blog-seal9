/*
 * The lesson player in plain JavaScript (a port of atlas's lesson-player.tsx, use-narration.ts
 * and lesson-sidebar.tsx): the stage, captions, the voiced narration with its timeline and
 * waveform, the explanation rail, the step list, the course sidebar and the phone controls.
 * Data comes from data/lessons/<id>.js (window.__LESSON) and data/catalog.js (window.__CATALOG).
 */
;(function () {
  const K = window.StageKit
  const D = window.__LESSON
  const host = document.querySelector("[data-player]")
  if (!D || !host) return
  const { lesson, terms, next, timing } = D
  const ROOT = new URL("../../", document.currentScript.src).href
  const I = K.icon
  const cn = (...a) => a.filter(Boolean).join(" ")
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
  const { captionAt, CHAPTER, FLOW_LABEL, fmtTime, safeHtml, splitTitle, stepInMode, packetColor, buildNarration, estimateTimings } = K
  const total = lesson.steps.length

  // ——— progress (same keys as atlas) ———
  const readDone = () => { try { return new Set(JSON.parse(localStorage.getItem("atlas-done") || "[]")) } catch { return new Set() } }
  const markDone = (id) => { const s = readDone(); if (s.has(id)) return; s.add(id); try { localStorage.setItem("atlas-done", JSON.stringify([...s])) } catch {} window.dispatchEvent(new Event("atlas-progress")) }
  const setLast = (v) => { try { localStorage.setItem("atlas-last", JSON.stringify(v)) } catch {} }

  // ——— narration: one clock for the whole lesson (voiced track, or a silent clock at reading speed) ———
  const fallback = buildNarration(lesson)
  const voicedAt = (i) => !!(timing && timing.steps && timing.steps[i] && timing.steps[i].file)
  const stepTimings = fallback.steps.map((fb, i) => (voicedAt(i) ? timing.steps[i] : estimateTimings(fb)))
  const N = {
    playing: false, time: 0, rate: 1,
    audio: new Audio(), preload: new Audio(), silentStart: null, silentOffset: 0, raf: 0,
    get voiced() { return voicedAt(S.step) },
    get current() { return stepTimings[S.step] },
    get duration() { return this.current.duration || 0 },
    get segments() { return this.current.segments },
    get active() { let a = -1; const segs = this.segments; for (let i = 0; i < segs.length; i++) if ((segs[i].start || 0) <= this.time + 0.05) a = i; return a },
    load() {
      const a = this.audio
      this.silentOffset = 0
      this.silentStart = this.playing ? performance.now() : null
      this.time = 0
      if (this.voiced) {
        a.src = new URL(this.current.file, ROOT).href
        a.playbackRate = this.rate
        if (this.playing) a.play().catch(() => { this.playing = false; sync() })
      } else { a.pause(); a.removeAttribute("src") }
      const nf = voicedAt(S.step + 1) ? timing.steps[S.step + 1].file : null
      if (nf) { this.preload.preload = "auto"; this.preload.src = new URL(nf, ROOT).href }
      this.loop()
    },
    loop() {
      cancelAnimationFrame(this.raf)
      if (!this.playing) return
      const tick = () => {
        let t
        if (this.voiced) {
          t = this.audio.currentTime
          if (this.audio.ended) { this.time = this.duration; this.playing = false; sync(); onStepEnd(); return }
        } else {
          t = this.silentOffset + ((performance.now() - (this.silentStart == null ? performance.now() : this.silentStart)) / 1000) * this.rate
          if (t >= this.duration) { this.time = this.duration; this.silentOffset = this.duration; this.playing = false; sync(); onStepEnd(); return }
        }
        this.time = t
        sync()
        this.raf = requestAnimationFrame(tick)
      }
      this.raf = requestAnimationFrame(tick)
    },
    play() {
      if (this.voiced) {
        if (this.audio.ended || this.audio.currentTime >= this.duration - 0.05) this.audio.currentTime = 0
        this.audio.play().then(() => { this.playing = true; this.loop(); sync() }).catch(() => { this.playing = false; sync() })
      } else {
        if (this.silentOffset >= this.duration - 0.05) this.silentOffset = 0
        this.silentStart = performance.now()
        this.playing = true
        this.loop()
      }
    },
    pause() {
      if (this.voiced) this.audio.pause()
      else this.silentOffset = this.time
      this.playing = false
      cancelAnimationFrame(this.raf)
    },
    seek(t) {
      const v = Math.max(0, Math.min(this.duration, t))
      if (this.voiced) this.audio.currentTime = v
      this.silentOffset = v
      this.silentStart = performance.now()
      this.time = v
    },
    /** keep playing into the next step (auto-advance) */
    continueNext() {
      this.playing = true
      if (this.voiced) this.audio.play().catch(() => { this.playing = false; sync() })
      else this.silentStart = performance.now()
      this.loop()
    },
    setRate(r) { this.rate = r; this.audio.playbackRate = r },
  }

  // ——— player state ———
  const initial = Math.max(1, Number(location.hash.slice(1)) || 1) - 1
  const S = { step: Math.min(Math.max(0, initial), total - 1), live: false, runId: 0, auto: true, tab: "explain", mode: null, manualCam: false, resetView: 0, flash: null, full: false, stageW: 0, hover: null, tlW: 500 }

  function go(n, keepLive = false) {
    const s = Math.min(Math.max(0, n), total - 1)
    const changed = s !== S.step
    S.step = s
    if (!keepLive) S.live = false
    history.replaceState(null, "", `#${s + 1}`)
    if (changed) { S.mode = null; N.load(); stepReached() }
    sync()
  }
  function onStepEnd() {
    if (S.auto && S.step < total - 1) { go(S.step + 1, true); N.continueNext(); sync() }
  }
  function play() {
    if (!S.live || N.time < 0.05 || N.time >= N.duration - 0.05) { S.live = true; S.runId++ }
    N.play()
    sync()
  }
  function toggle() {
    if (S.live) S.flash = { k: Date.now(), playing: !N.playing }
    if (N.playing) { N.pause(); sync() } else play()
  }
  function jumpTo(i, t) {
    S.live = true
    S.runId++
    if (i === S.step) { N.seek(t); sync(); return }
    go(i, true)
    N.seek(t)
    sync()
  }
  function manualGo(s) {
    if (N.playing) { go(s, true); S.runId++; sync() } else go(s)
  }
  function stepReached() {
    if (S.step === total - 1) markDone(lesson.id)
    setLast({ id: lesson.id, step: S.step, total, title: splitTitle((lesson.vi && lesson.vi.title) || lesson.title).vi })
  }

  // ——— the frame (the same markup as atlas) ———
  const headerHtml = host.querySelector("template[data-player-header]").innerHTML
  host.innerHTML = `
    <div class="flex min-w-0 flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1 [&amp;>header]:shrink-0">
      <div class="content-in">${headerHtml}</div>
      <section class="panel flex flex-col overflow-hidden lg:min-h-[500px] lg:flex-1">
        <div data-r="head"></div>
        <div data-r="stagebox" class="stage-grid relative h-[54vh] min-h-[300px] w-full overflow-hidden border-y lg:h-auto lg:min-h-[300px] lg:flex-1">
          <div data-r="legend"></div><div data-r="tools"></div><div data-r="notes"></div><div data-r="overlay"></div><div data-r="caption"></div>
        </div>
        <div class="flex items-start gap-3 px-4 pt-2 pb-2.5 sm:gap-4 sm:px-5">
          <span class="max-lg:hidden" data-r="playbtn"></span>
          <div class="flex min-w-0 flex-1 flex-col" data-r="timeline"></div>
          <span class="tnum hidden h-11 shrink-0 items-center text-[13px] sm:flex" data-r="elapsed"></span>
        </div>
      </section>
    </div>
    <aside class="panel flex min-w-0 flex-col overflow-hidden lg:h-full lg:min-h-0" data-r="rail"></aside>
    <div data-r="mobilebar" class="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-card/95 px-3 py-2.5 backdrop-blur-md [padding-bottom:max(0.625rem,env(safe-area-inset-bottom))] lg:hidden"></div>`
  const R = {}
  host.querySelectorAll("[data-r]").forEach((e) => { R[e.dataset.r] = e })
  const keys = {}
  /** set a region's markup only when what it shows changed */
  const put = (name, key, html) => { if (keys[name] === key) return false; keys[name] = key; R[name].innerHTML = html(); return true }

  const stage = new Stage(R.stagebox, lesson, {
    interactive: true,
    onTap: () => (S.live || N.playing ? toggle() : play()),
    onSwipe: (d) => manualGo(S.step + d),
    onManual: (m) => { S.manualCam = m; sync() },
  })

  new ResizeObserver(() => { S.stageW = R.stagebox.clientWidth; sync() }).observe(R.stagebox)
  document.addEventListener("fullscreenchange", () => { S.full = document.fullscreenElement === R.stagebox; R.stagebox.classList.toggle("h-dvh", S.full); R.stagebox.classList.toggle("border-0", S.full); sync() })
  new ResizeObserver(() => { S.tlW = R.timeline.firstElementChild ? R.timeline.firstElementChild.clientWidth : R.timeline.clientWidth; keys.timeline = null; sync() }).observe(R.timeline)

  // ——— pieces ———
  const CHAPTER_BG = { problem: "rgb(242 111 33 / 16%)", tradeoff: "rgb(242 111 33 / 16%)", solution: "var(--sea-t)" }
  const chapterChip = (c) => (c ? `<span class="chapter" style="background:${CHAPTER_BG[c] || "var(--sky-t)"}">${esc(CHAPTER[c] || c)}</span>` : "")
  const CHANGE = {
    "+": { icon: "Plus", cls: "bg-[var(--green-t)] text-[var(--tag-good-ink)]", label: "thêm" },
    "~": { icon: "RefreshCw", cls: "bg-[var(--yellow-t)] text-[var(--tag-warn-ink)]", label: "đổi" },
    "-": { icon: "Minus", cls: "bg-[var(--red-t)] text-[var(--tag-bad-ink)]", label: "bỏ" },
  }
  const CALLOUT = {
    insight: { label: "Ý chính", icon: "Lightbulb", color: "#0ea5e9" },
    tip: { label: "Mẹo", icon: "Wand", color: "#0369a1" },
    warn: { label: "Cẩn thận", icon: "TriangleAlert", color: "#f26f21" },
    next: { label: "Bài tiếp theo", icon: "ArrowRight", color: "#64748b" },
    azure: { label: "Trên Azure", icon: "Cloud", color: "#0284c7" },
  }
  const playBtn = (playing) => `<button data-act="toggle" aria-label="${playing ? "Tạm dừng" : "Phát"}" class="is-cta grid size-11 shrink-0 place-items-center rounded-full bg-[var(--blue-500)] text-white shadow-[0_6px_16px_-6px_rgb(37_99_235/70%)] transition-transform hover:scale-105 active:scale-95 dark:text-[#0c1520]">${playing ? I("Pause", "size-4 fill-current") : I("Play", "size-4 translate-x-px fill-current")}</button>`
  const nameOf = (i) => ((lesson.vi && lesson.vi.steps && lesson.vi.steps[i] && lesson.vi.steps[i].short) || lesson.steps[i].short)

  function view() {
    const base = lesson.steps[S.step]
    const St = stepInMode(base, S.mode)
    const V0 = (lesson.vi && lesson.vi.steps && lesson.vi.steps[S.step]) || {}
    const VM = S.mode && V0.modes ? V0.modes[S.mode] : undefined
    const V = {
      ...V0,
      body: S.mode ? (VM && VM.body) || (St.body !== base.body ? St.body : V0.body) : V0.body,
      callout: S.mode ? (VM && VM.callout) || (St.callout !== base.callout ? St.callout && St.callout.text : V0.callout) : V0.callout,
    }
    return { base, St, V }
  }

  function headHtml() {
    const { base, St, V } = view()
    const modes = base.modes ? [null, ...Object.keys(base.modes)] : null
    const modeName = (m) => (m ? (base.modes[m].metrics && base.modes[m].metrics.proto) || m.toUpperCase() : (base.metrics && base.metrics.proto) || "Mặc định")
    let h = `<div class="content-in flex flex-col gap-3 px-4 pt-4 pb-3 sm:px-5"><div class="flex min-w-0 flex-col gap-1.5"><div class="flex items-center gap-2.5">${chapterChip(St.chapter)}<span class="tnum text-[12.5px] font-semibold text-muted-foreground">Bước ${S.step + 1} / ${total}</span>`
    if (modes) h += `<div role="radiogroup" aria-label="Phiên bản của bước" class="ml-auto flex rounded-lg bg-muted p-0.5">${modes.map((m) => `<button role="radio" aria-checked="${S.mode === m}" data-mode="${m || ""}" class="${cn("h-7 rounded-md px-2.5 text-[12px] font-bold transition-colors", S.mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}">${esc(modeName(m))}</button>`).join("")}</div>`
    h += `</div><p class="text-[17px] leading-[23px] font-bold text-pretty lg:line-clamp-2 lg:h-[46px]">${esc(splitTitle(V.title || St.title).vi)}</p></div>`
    if (St.metrics && lesson.metrics.length) h += `<dl class="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-4">${lesson.metrics.map((m) => `<div class="metric"><dt class="metric__label">${esc(m.label)}</dt><dd class="metric__value metric-value">${esc(St.metrics[m.id] || "–")}</dd></div>`).join("")}</dl>`
    return h + `</div>`
  }

  function railHtml() {
    const { St, V } = view()
    const docked = !!(St.notes && St.notes.length) && S.stageW >= 900
    let h = `<div class="shrink-0 p-3 pb-0"><div class="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="tablist">`
    for (const [k, label, icon] of [["explain", "Giải thích", "BookOpen"], ["steps", `Các bước · ${total}`, "ListOrdered"]]) {
      h += `<button role="tab" aria-selected="${S.tab === k}" data-tab="${k}" class="${cn("flex h-9 items-center justify-center gap-2 rounded-lg text-[13.5px] font-bold transition-colors", S.tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}">${I(icon, "size-4")} ${esc(label)}</button>`
    }
    h += `</div></div>`
    if (S.tab === "steps") {
      h += `<ol class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3 [&amp;>*]:shrink-0">`
      lesson.steps.forEach((st, i) => {
        const vi = (lesson.vi && lesson.vi.steps && lesson.vi.steps[i]) || {}
        h += `<li><button data-go="${i}" class="${cn("flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors", i === S.step ? "bg-accent" : "hover:bg-muted")}"><span class="${cn("tnum mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold", i === S.step ? "bg-[var(--blue-500)] text-white dark:text-[#0c1520]" : i < S.step ? "bg-[var(--blue-soft)] text-[var(--blue-600)]" : "bg-muted text-text-2")}">${i < S.step ? I("Check", "size-3.5", { strokeWidth: 3 }) : i + 1}</span><span class="flex min-w-0 flex-col gap-0.5"><span class="text-[12px] font-semibold text-muted-foreground">${esc(vi.short || st.short)}</span><span class="text-[14px] leading-snug font-semibold">${esc(splitTitle(vi.title || st.title).vi)}</span></span></button></li>`
      })
      h += `</ol>`
    } else {
      h += `<article class="content-in flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-5 [&amp;>*]:shrink-0">`
      h += `<header class="flex flex-col gap-2.5"><div class="flex items-center justify-between gap-3">${chapterChip(St.chapter)}<span class="tnum text-[12.5px] font-semibold text-muted-foreground">Bước ${S.step + 1} / ${total}</span></div><h2 class="text-[22px] leading-tight font-extrabold tracking-tight text-pretty">${esc(splitTitle(V.title || St.title).vi)}</h2></header>`
      h += `<div class="prose-lesson flex flex-col gap-4 text-[15.5px] leading-[1.7] text-text-2">${(V.body || St.body).map((p) => `<p>${safeHtml(p, terms)}</p>`).join("")}</div>`
      if (V.callout || St.callout) {
        const kind = (St.callout && St.callout.kind) || "insight"
        const c = CALLOUT[kind] || CALLOUT.insight
        h += `<aside class="${cn("callout prose-lesson", `callout--${CALLOUT[kind] ? kind : "insight"}`)}"><p class="callout__head"><span class="callout__icon" style="background:${c.color}">${I(c.icon, "size-3.5")}</span>${esc(c.label)}</p><p class="text-[14.5px] leading-[1.65] text-foreground">${safeHtml(V.callout || (St.callout && St.callout.text), terms)}</p></aside>`
      }
      if (St.changes && St.changes.length) {
        h += `<section class="flex flex-col gap-2.5"><h3 class="text-[11.5px] font-extrabold tracking-wider text-muted-foreground uppercase">Ở bước này</h3><ul class="flex flex-col gap-2">`
        for (const l of St.changes) {
          const m = /^([+~\-−])\s*/.exec(l)
          const k = m ? (m[1] === "−" ? "-" : m[1]) : "~"
          const c = CHANGE[k] || CHANGE["~"]
          h += `<li class="flex items-start gap-2.5 text-[14px] leading-snug text-text-2"><span class="${cn("mt-px grid size-5 shrink-0 place-items-center rounded-md", c.cls)}" aria-label="${c.label}">${I(c.icon, "size-3", { strokeWidth: 3 })}</span><span>${esc(m ? l.slice(m[0].length) : l)}</span></li>`
        }
        h += `</ul></section>`
      }
      if (!docked) (St.notes || []).forEach((nt, j) => {
        const vn = (V.notes && V.notes[j]) || {}
        h += `<figure class="overflow-hidden rounded-xl border"><figcaption class="border-b bg-muted px-4 py-2 text-[11.5px] font-extrabold tracking-wider text-text-2 uppercase">${esc(vn.title || nt.title)}</figcaption><pre class="bg-card px-4 py-3 font-mono text-[12.5px] leading-6 break-words whitespace-pre-wrap text-foreground">${esc((vn.lines || nt.lines).join("\n"))}</pre></figure>`
      })
      if (S.step === 0 && lesson.goals.length) {
        h += `<section class="flex flex-col gap-3 border-t pt-4"><h3 class="text-[11.5px] font-extrabold tracking-wider text-muted-foreground uppercase">Trong bài này bạn sẽ</h3><ul class="flex flex-col gap-2.5 text-[14.5px] leading-snug text-text-2">`
        lesson.goals.forEach((g, i) => { h += `<li class="flex gap-3"><span class="tnum grid size-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-accent-foreground">${g.step || i + 1}</span><span class="pt-0.5">${esc((lesson.vi && lesson.vi.goals && lesson.vi.goals[i]) || g.text)}</span></li>` })
        h += `</ul></section>`
      }
      if (S.step === total - 1) {
        h += `<section class="flex flex-col gap-4 border-t pt-4"><h3 class="text-[11.5px] font-extrabold tracking-wider text-muted-foreground uppercase">Cần nhớ</h3><ul class="prose-lesson flex flex-col gap-2.5 text-[14.5px] leading-6 text-text-2">`
        lesson.takeaways.forEach((t, i) => { h += `<li class="flex gap-3"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--blue-500)]"></span><span>${safeHtml((lesson.vi && lesson.vi.takeaways && lesson.vi.takeaways[i]) || t, terms)}</span></li>` })
        h += `</ul>`
        const vt = lesson.vi && lesson.vi.terms
        if (vt && vt.length) h += `<details class="group rounded-xl border px-4 py-3"><summary class="cursor-pointer text-[13.5px] font-bold">Thuật ngữ trong bài (${vt.length})</summary><dl class="mt-3 flex flex-col gap-2.5 text-[13.5px] leading-snug">${vt.map((t) => `<div><dt class="font-bold text-foreground">${esc(t.term)}</dt><dd class="text-text-2">${esc(t.def)}</dd></div>`).join("")}</dl></details>`
        if (next) h += `<a href="${ROOT}learn/${next.id}.html#1" class="group flex items-center justify-between gap-4 rounded-xl border bg-accent px-4 py-3 transition-colors hover:border-[var(--blue-line)]"><span class="flex flex-col"><span class="text-[11.5px] font-extrabold tracking-wider text-accent-foreground uppercase">Bài tiếp theo</span><span class="text-[14px] font-bold">${esc(splitTitle(next.title).vi)}</span></span>${I("ChevronRight", "size-5 text-accent-foreground")}</a>`
        h += `</section>`
      }
      h += `</article>`
    }
    h += `<div class="mt-auto hidden shrink-0 flex-col gap-2 border-t px-5 py-4 lg:flex"><div class="flex items-center justify-between gap-2"><button class="btn-outline" data-go="${S.step - 1}"${S.step === 0 ? " disabled" : ""}>${I("ChevronLeft", "size-4")} Trước</button><button class="btn-primary" data-go="${S.step + 1}"${S.step === total - 1 ? " disabled" : ""}>Bước tiếp ${I("ArrowRight", "size-4")}</button></div><p class="hidden items-center justify-end gap-1.5 text-[11.5px] text-muted-foreground sm:flex"><kbd class="kbd-iso">Space</kbd> phát / dừng <kbd class="kbd-iso ml-2">←</kbd><kbd class="kbd-iso">→</kbd> đổi bước</p></div>`
    return h
  }

  const GAP = 4
  function timelineHtml() {
    const steps = stepTimings, k = steps.length, step = S.step
    const w = S.tlW
    const durs = steps.map((s) => Math.max(1, s.duration || 1))
    // the current step takes at least 30% of the line; the others share the rest by length
    const avail = Math.max(10, w - GAP * (k - 1))
    const curW = Math.max(avail * 0.3, (avail * durs[step]) / durs.reduce((a, b) => a + b, 0))
    const restD = durs.reduce((a, d, i) => a + (i === step ? 0 : d), 0) || 1
    let x = 0
    const geo = durs.map((d, i) => { const wd = i === step ? curW : ((avail - curW) * d) / restD; const g = { x, w: wd }; x += wd + GAP; return g })
    S.geo = geo; S.durs = durs
    const time = S.live ? N.time : 0, active = S.live ? N.active : -1
    const dur = durs[step] || 1
    const progress = Math.min(1, time / dur)
    const peaks = steps[step] && steps[step].peaks
    const voiced = !!(steps[step] && steps[step].file) && !!(peaks && peaks.length)
    let bars = []
    if (voiced) {
      const nb = Math.max(8, Math.floor(((geo[step] && geo[step].w) || 100) / 4))
      bars = Array.from({ length: nb }, (_, i) => { const a = Math.floor((i / nb) * peaks.length), b = Math.max(a + 1, Math.floor(((i + 1) / nb) * peaks.length)); return Math.max(0.14, Math.max(...peaks.slice(a, b))) })
    }
    const cur = steps[step] && steps[step].segments[active]
    const hover = S.hover
    const key = [step, w, voiced ? Math.floor(progress * bars.length) : Math.floor(progress * 200), active, hover ? `${hover.i}:${hover.x}` : ""].join("|")
    return { key, html: () => {
      let h = `<div class="relative h-11 cursor-pointer select-none" data-tl role="slider" aria-label="Tiến độ bài học" aria-valuemin="0" aria-valuemax="${k}" aria-valuenow="${(step + progress).toFixed(2)}">`
      geo.forEach((g, i) => {
        const state = i === step ? "current" : i < step ? "done" : "todo"
        const lit = hover && hover.i === i && state !== "current"
        h += `<div class="absolute inset-y-0 flex items-center transition-[left,width] duration-500 ease-out" style="left:${g.x}px;width:${g.w}px">`
        if (state === "current" && voiced) {
          h += `<div class="relative flex h-full w-full items-center">`
          if (cur) h += `<span class="absolute inset-y-2 rounded-md bg-[var(--blue-soft)] transition-[left,width] duration-300" style="left:${(((cur.start || 0) / dur) * 100)}%;width:${((((cur.end || 0) - (cur.start || 0)) / dur) * 100)}%"></span>`
          h += `<div class="relative flex h-7 w-full items-center justify-between">${bars.map((v, j) => `<span class="${cn("w-[2px] shrink-0 rounded-full", (j + 0.5) / bars.length <= progress ? "bg-[var(--blue-500)]" : "bg-[var(--line-strong)]")}" style="height:${(v * 100).toFixed(1)}%"></span>`).join("")}</div>`
          h += `<span class="absolute inset-y-2 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style="left:${progress * 100}%"></span></div>`
        } else {
          h += `<span class="${cn("relative w-full overflow-hidden rounded-full transition-[height]", state === "current" ? "h-2" : lit ? "h-2" : "h-1.5", state === "todo" ? "bg-[var(--line)]" : "bg-[var(--blue-soft)]")}"><span class="absolute inset-y-0 left-0 rounded-full bg-[var(--blue-500)]" style="width:${state === "done" ? "100%" : state === "current" ? `${progress * 100}%` : "0%"}"></span></span>`
        }
        h += `</div>`
      })
      if (hover) {
        const seg = steps[hover.i].segments.find((s) => (s.start || 0) <= hover.t && hover.t <= (s.end || 0) + 0.4)
        h += `<span class="pointer-events-none absolute bottom-full z-20 mb-1 flex w-max max-w-[300px] -translate-x-1/2 flex-col gap-0.5 rounded-lg bg-[#13202f] px-2.5 py-1.5 text-white shadow-lg ring-1 ring-white/10" style="left:clamp(90px, ${hover.x}px, calc(100% - 90px))"><span class="text-[11px] font-bold text-[#a9c9f2]">Bước ${hover.i + 1} · ${esc(nameOf(hover.i))} <span class="tnum font-semibold text-white/70">· ${fmtTime(hover.t)}</span></span>${seg ? `<span class="line-clamp-2 text-[12px] leading-snug font-medium">${esc(seg.text)}</span>` : ""}</span>`
      }
      h += `</div><div class="flex h-6 items-center justify-between gap-3 text-[12.5px]"><span class="min-w-0 truncate"><span class="tnum font-semibold text-muted-foreground">Bước ${step + 1}/${k} · </span><span class="font-bold text-[var(--blue-600)]">${esc(nameOf(step))}</span></span>`
      if (step < k - 1) h += `<button data-jump="${step + 1}" class="group flex min-w-0 shrink items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"><span class="shrink-0">Tiếp:</span><span class="truncate font-semibold text-text-2 group-hover:text-foreground">${step + 2} · ${esc(nameOf(step + 1))}</span>${I("ArrowRight", "size-3.5 shrink-0")}</button>`
      return h + `</div>`
    } }
  }

  // ——— one pass that brings every region up to date ———
  let syncing = false
  function sync() {
    if (syncing) return
    syncing = true
    try {
      const { St, V } = view()
      const docked = !!(St.notes && St.notes.length) && S.stageW >= 900
      const insets = { top: S.stageW < 520 ? 52 : 56, right: docked ? 300 : 18, bottom: S.stageW < 520 ? 76 : 70, left: 18 }
      const activeSeg = S.live ? N.active : Infinity
      stage.update({ step: S.step, segments: N.segments, activeSeg, runId: S.runId, playing: N.playing, rate: N.rate, mode: S.mode, insets, resetView: S.resetView })

      put("head", `${S.step}|${S.mode}`, headHtml)
      const kinds = [...new Set((St.flows || []).flatMap((f) => (f.back ? [f.kind, f.backKind || "resp"] : [f.kind])))]
      put("legend", `${S.step}|${S.mode}`, () => (kinds.length ? `<div class="pointer-events-none absolute top-3 left-3 z-10 flex max-w-[55%] flex-wrap gap-1.5 max-sm:hidden">${kinds.map((k) => `<span class="legend-chip"><span class="size-2 rounded-full" style="background:${packetColor(k)}"></span>${esc((lesson.legend && lesson.legend[k]) || FLOW_LABEL[k] || k)}</span>`).join("")}</div>` : ""))
      put("tools", `${N.rate}|${S.auto}|${S.manualCam}|${S.full}`, () => `<div class="stage-tools absolute top-3 right-3 z-10" role="toolbar" aria-label="Điều khiển sân khấu">
          <button class="stage-tool tnum w-auto px-2 text-[12.5px] font-bold" data-act="rate" aria-label="Tốc độ đọc ${N.rate}×" title="Tốc độ đọc">${N.rate}×</button>
          <button role="switch" aria-checked="${S.auto}" data-act="auto" class="${cn("stage-tool", S.auto && "is-on")}" title="${S.auto ? "Tự sang bước: bật" : "Tự sang bước: tắt"}" aria-label="Tự sang bước tiếp">${I("ListOrdered", "size-4")}</button>
          <button class="stage-tool" data-act="replay" title="Phát lại bước này" aria-label="Phát lại bước này">${I("RotateCcw", "size-4")}</button>
          ${S.manualCam ? `<button class="stage-tool is-on" data-act="reset-view" title="Về khung tự động" aria-label="Về khung tự động">${I("ScanSearch", "size-4")}</button>` : ""}
          <button class="stage-tool max-sm:hidden" data-act="full" title="${S.full ? "Thoát toàn màn hình" : "Toàn màn hình"}" aria-label="${S.full ? "Thoát toàn màn hình" : "Toàn màn hình"}">${S.full ? I("Minimize2", "size-4") : I("Maximize2", "size-4")}</button>
        </div>`)
      put("notes", `${S.step}|${S.mode}|${docked}`, () => (docked ? `<div class="content-in absolute top-14 right-3 bottom-20 z-10 flex w-[276px] flex-col gap-2 overflow-hidden">${(St.notes || []).map((nt, j) => { const vn = (V.notes && V.notes[j]) || {}; return `<figure class="stage-note"><figcaption>${esc(vn.title || nt.title)}</figcaption><pre>${esc((vn.lines || nt.lines).join("\n"))}</pre></figure>` }).join("")}</div>` : ""))
      put("overlay", `${S.live}|${N.playing}|${S.flash ? S.flash.k : ""}|${N.voiced}|${N.duration}`, () => {
        let h = ""
        if (S.live && !N.playing) h += `<span class="is-cta pointer-events-none absolute top-1/2 left-1/2 z-10 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--blue-500)] text-white shadow-[0_10px_30px_-8px_rgb(37_99_235/70%)] dark:text-[#0c1520]">${I("Play", "size-7 translate-x-0.5 fill-current")}</span>`
        if (S.flash && S.live && N.playing) h += `<span class="tap-flash pointer-events-none absolute top-1/2 left-1/2 z-10 grid size-16 place-items-center rounded-full bg-[#0f1a28]/60 text-white">${I("Pause", "size-7 fill-current")}</span>`
        if (!S.live && !N.playing) h += `<button data-act="play" class="btn-primary absolute top-1/2 left-1/2 z-10 h-11 -translate-x-1/2 -translate-y-1/2 rounded-full px-5 text-[14px] whitespace-nowrap shadow-[0_10px_30px_-8px_rgb(37_99_235/70%)] sm:h-12 sm:px-6 sm:text-[15px]">${I("Volume2", "size-4")} Nghe bài giảng <span class="font-medium opacity-80">${N.voiced ? fmtTime(N.duration) : "phụ đề"}</span></button>`
        return h
      })
      const seg = S.live && N.active >= 0 ? N.segments[N.active] : null
      const caption = seg ? captionAt(seg.text, seg.start || 0, seg.end == null ? seg.start || 0 : seg.end, N.time) : null
      put("caption", caption ? `${N.active}-${caption.index}|${docked}` : "", () => (caption ? `<div class="pointer-events-none absolute inset-x-3 bottom-4 z-10 flex justify-center sm:inset-x-6" style="padding-right:${docked ? 290 : 0}px"><p class="caption-in max-w-[38rem] rounded-xl bg-[#0f1a28]/94 px-4 py-2 text-center text-[14px] leading-[1.45] font-semibold text-balance text-white shadow-[0_8px_24px_-12px_rgb(0_0_0/50%)] sm:text-[15px]">${esc(caption.text)}</p></div>` : ""))
      put("playbtn", String(N.playing), () => playBtn(N.playing))
      const tl = timelineHtml()
      put("timeline", tl.key, tl.html)
      const lessonTotal = stepTimings.reduce((a, s) => a + (s.duration || 0), 0)
      const elapsed = stepTimings.slice(0, S.step).reduce((a, s) => a + (s.duration || 0), 0) + (S.live ? N.time : 0)
      put("elapsed", `${fmtTime(elapsed)}|${fmtTime(lessonTotal)}`, () => `<span class="font-bold text-foreground">${fmtTime(elapsed)}</span><span class="text-muted-foreground">&nbsp;/ ${fmtTime(lessonTotal)}</span>`)
      put("rail", `${S.step}|${S.mode}|${S.tab}|${docked}`, railHtml)
      put("mobilebar", `${S.step}|${N.playing}`, () => `<button class="btn-outline h-11 flex-1 px-3" data-go="${S.step - 1}"${S.step === 0 ? " disabled" : ""}>${I("ChevronLeft", "size-4")} Trước</button><button data-act="toggle" class="btn-primary size-11 shrink-0 rounded-full p-0" aria-label="${N.playing ? "Tạm dừng" : "Phát"}">${N.playing ? I("Pause", "size-4 fill-current") : I("Play", "size-4 translate-x-px fill-current")}</button><button class="btn-primary h-11 flex-1 px-3" data-go="${S.step + 1}"${S.step === total - 1 ? " disabled" : ""}>Tiếp ${I("ArrowRight", "size-4")}</button>`)
    } finally { syncing = false }
  }

  // ——— input ———
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act], [data-go], [data-tab], [data-mode], [data-jump]")
    if (!t || !document.body.contains(t)) return
    if (t.dataset.go !== undefined && !t.disabled) { manualGo(Number(t.dataset.go)); if (S.tab === "steps" && t.closest("ol")) { S.tab = "explain"; sync() } return }
    if (t.dataset.tab) { S.tab = t.dataset.tab; sync(); return }
    if (t.dataset.mode !== undefined && t.closest('[role="radiogroup"]')) { S.mode = t.dataset.mode || null; sync(); return }
    if (t.dataset.jump !== undefined) { jumpTo(Number(t.dataset.jump), 0); return }
    const a = t.dataset.act
    if (a === "toggle") toggle()
    else if (a === "play") play()
    else if (a === "rate") { N.setRate(N.rate === 1 ? 1.25 : N.rate === 1.25 ? 1.5 : N.rate === 1.5 ? 0.85 : 1); sync() }
    else if (a === "auto") { S.auto = !S.auto; sync() }
    else if (a === "replay") { S.live = true; S.runId++; N.seek(0); if (!N.playing) N.play(); sync() }
    else if (a === "reset-view") { S.resetView++; sync() }
    else if (a === "full") { if (document.fullscreenElement) document.exitFullscreen(); else R.stagebox.requestFullscreen && R.stagebox.requestFullscreen() }
  })
  const pick = (clientX) => {
    const box = R.timeline.querySelector("[data-tl]")
    const r = box.getBoundingClientRect(), geo = S.geo, k = geo.length
    const x = Math.max(0, Math.min(r.width, clientX - r.left))
    let i = geo.findIndex((g) => x <= g.x + g.w + GAP / 2)
    if (i < 0) i = k - 1
    return { i, t: Math.max(0, Math.min(1, (x - geo[i].x) / geo[i].w)) * S.durs[i], x: Math.round(x) }
  }
  R.timeline.addEventListener("click", (e) => { if (!e.target.closest("[data-tl]")) return; const h = pick(e.clientX); jumpTo(h.i, h.t) })
  R.timeline.addEventListener("pointermove", (e) => { if (!e.target.closest("[data-tl]")) { if (S.hover) { S.hover = null; sync() } return } S.hover = pick(e.clientX); sync() })
  R.timeline.addEventListener("pointerleave", () => { S.hover = null; sync() })
  window.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === " ") { e.preventDefault(); toggle() }
    else if (e.key === "ArrowRight") manualGo(S.step + 1)
    else if (e.key === "ArrowLeft") manualGo(S.step - 1)
  })
  window.addEventListener("hashchange", () => { const n = Math.max(1, Number(location.hash.slice(1)) || 1) - 1; if (n !== S.step) go(n) })

  // ——— the course sidebar (desktop panel, drawer on smaller screens) ———
  const CAT = window.__CATALOG
  const MOD_TONES = ["sky", "sea"]
  function tree(el) {
    const data = CAT
    const current = lesson.id
    const courseOfLesson = (id) => data.courses.find((c) => c.mods.some((m) => m.lessons.some((l) => l.id === id)))
    let course = courseOfLesson(current) || data.courses[0]
    const curMod = course.mods.find((m) => m.lessons.some((l) => l.id === current))
    let open = new Set(curMod ? [curMod.id] : course.mods[0] ? [course.mods[0].id] : [])
    let menu = false
    const draw = () => {
      const done = readDone()
      const lessons = course.mods.flatMap((m) => m.lessons)
      const courseDone = lessons.filter((l) => done.has(l.id)).length
      const allDone = data.courses.flatMap((c) => c.mods.flatMap((m) => m.lessons)).filter((l) => done.has(l.id)).length
      let h = `<div class="flex h-full min-h-0 flex-col"><div class="relative flex flex-col gap-3 px-4 pt-4 pb-3"><div class="flex items-baseline justify-between"><div class="flex flex-col"><span class="text-[15px] font-extrabold">Khóa học</span><span class="text-xs text-muted-foreground">${allDone}/${data.total} bài đã học</span></div></div><div class="bar"><span style="width:${(allDone / Math.max(1, data.total)) * 100}%"></span></div>`
      h += `<button type="button" data-tree="menu" aria-expanded="${menu}" class="flex w-full items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors hover:border-[var(--blue-line)] hover:bg-muted"><span class="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">${I("GraduationCap", "size-4")}</span><span class="flex min-w-0 flex-1 flex-col"><span class="truncate text-[13px] font-bold">${esc(course.title)}</span><span class="text-[11.5px] text-muted-foreground">${course.mods.length} module, ${courseDone}/${lessons.length} bài</span></span>${I("ChevronsUpDown", "size-4 shrink-0 text-muted-foreground")}</button>`
      if (menu) h += `<div class="tree-menu" role="menu">${data.courses.map((c) => `<button type="button" role="menuitem" data-tree-course="${c.id}" class="tree-menu__item"><span class="min-w-0 flex-1 truncate">${esc(c.title)}</span><span class="tnum text-xs text-muted-foreground">${c.mods.reduce((a, m) => a + m.lessons.length, 0)}</span>${c.id === course.id ? I("Check", "size-4 text-[var(--blue-500)]") : ""}</button>`).join("")}</div>`
      h += `</div><div class="min-h-0 flex-1 overflow-y-auto px-3 pb-4" data-tree-scroll><ul class="flex flex-col gap-2">`
      course.mods.forEach((m, mi) => {
        const isOpen = open.has(m.id)
        const d = m.lessons.filter((l) => done.has(l.id)).length
        h += `<li class="${cn("rounded-2xl border transition-colors", isOpen ? "border-[var(--line)] bg-card" : "border-transparent")}"><button type="button" data-tree-mod="${m.id}" aria-expanded="${isOpen}" class="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors hover:bg-muted"><span class="mod-num" style="background:var(--${MOD_TONES[mi % MOD_TONES.length]}-t)">${esc(m.num)}</span><span class="flex min-w-0 flex-1 flex-col"><span class="text-[13.5px] leading-snug font-bold text-pretty">${esc(m.title)}</span><span class="text-[11.5px] text-muted-foreground">${d}/${m.lessons.length} hoàn thành</span></span>${I("ChevronDown", cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180"))}</button>`
        if (isOpen) {
          h += `<ol class="flex flex-col gap-0.5 px-1.5 pb-2">`
          for (const l of m.lessons) {
            const cur = l.id === current, isDone = done.has(l.id)
            h += `<li><a href="${ROOT}learn/${l.id}.html#1"${cur ? ' aria-current="page"' : ""} class="${cn("flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-[13px] leading-snug transition-colors", cur ? "bg-accent font-bold text-foreground" : "text-text-2 hover:bg-muted")}"><span class="${cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-[1.5px]", isDone ? "border-[var(--positive)] bg-[var(--positive)] text-white" : cur ? "border-[var(--blue-500)]" : "border-[var(--line-strong)]")}">${isDone ? I("Check", "size-2.5", { strokeWidth: 3 }) : cur ? `<span class="size-1.5 rounded-full bg-[var(--blue-500)]"></span>` : ""}</span><span class="min-w-0 flex-1">${esc(l.title)}</span><span class="flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">${l.voiced ? `<span class="size-1.5 rounded-full bg-[var(--blue-500)]" aria-label="có giọng đọc"></span>` : ""}${l.minutes}p</span></a></li>`
          }
          h += `</ol>`
        }
        h += `</li>`
      })
      h += `</ul></div></div>`
      const sc = el.querySelector("[data-tree-scroll]")
      const top = sc ? sc.scrollTop : null
      el.innerHTML = h
      const sc2 = el.querySelector("[data-tree-scroll]")
      if (top !== null) sc2.scrollTop = top
    }
    el.addEventListener("click", (e) => {
      const t = e.target.closest("[data-tree], [data-tree-course], [data-tree-mod]")
      if (!t) return
      if (t.dataset.tree === "menu") { menu = !menu; draw(); return }
      if (t.dataset.treeCourse) { course = data.courses.find((c) => c.id === t.dataset.treeCourse) || course; open = new Set(course.mods[0] ? [course.mods[0].id] : []); menu = false; draw(); return }
      if (t.dataset.treeMod) { const id = t.dataset.treeMod; if (open.has(id)) open.delete(id); else open.add(id); draw() }
    })
    document.addEventListener("click", (e) => { if (menu && !e.target.closest("[data-tree], .tree-menu")) { menu = false; draw() } })
    window.addEventListener("atlas-progress", draw)
    draw()
    requestAnimationFrame(() => { const a = el.querySelector('[aria-current="page"]'); if (a) a.scrollIntoView({ block: "nearest" }) })
  }
  const side = document.querySelector("[data-sidebar]")
  if (side && CAT) tree(side)
  // drawer: "Mục lục" in the lesson header
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-open-toc]")) return
    let sheet = document.querySelector(".toc-sheet")
    if (!sheet) {
      sheet = document.createElement("div")
      sheet.className = "toc-sheet"
      sheet.innerHTML = `<div class="toc-sheet__scrim" data-close-toc></div><div class="toc-sheet__panel" role="dialog" aria-label="Mục lục"><button type="button" class="toc-sheet__x stage-tool" data-close-toc aria-label="Đóng">${I("X", "size-4")}</button><div class="h-full" data-toc-tree></div></div>`
      document.body.appendChild(sheet)
      tree(sheet.querySelector("[data-toc-tree]"))
      sheet.addEventListener("click", (ev) => { if (ev.target.closest("[data-close-toc]") || ev.target.closest("a")) sheet.classList.remove("is-open") })
    }
    requestAnimationFrame(() => sheet.classList.add("is-open"))
  })
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const s = document.querySelector(".toc-sheet.is-open"); if (s) s.classList.remove("is-open") } })

  // ——— go ———
  S.stageW = R.stagebox.clientWidth
  N.load()
  stepReached()
  sync()
})()
