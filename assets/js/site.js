/*
 * What the atlas client components do on the catalog and course pages, in plain JavaScript:
 * theme switch, header pill and search (⌘K), reveal on scroll, counting numbers, the sticky
 * category chips, progress made in this browser (localStorage), the course map's intro and
 * hover, the module rail.
 */
;(function () {
  const ROOT = new URL("../../", document.currentScript.src).href
  const $ = (s, el = document) => el.querySelector(s)
  const $$ = (s, el = document) => [...el.querySelectorAll(s)]
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

  // ——— theme (light by default) ———
  const themeBtn = $("[data-theme-toggle]")
  const syncTheme = () => { if (themeBtn) themeBtn.toggleAttribute("data-dark", document.documentElement.classList.contains("dark")) }
  syncTheme()
  themeBtn && themeBtn.addEventListener("click", () => {
    const next = !document.documentElement.classList.contains("dark")
    document.documentElement.classList.toggle("dark", next)
    try { localStorage.setItem("theme", next ? "dark" : "light") } catch {}
    syncTheme()
  })

  // ——— header: the pill under the active tab, a hairline once scrolled ———
  const pill = $("[data-seg-pill]"), on = $(".seg-nav__link.is-on")
  const measurePill = () => { if (pill && on) { pill.style.transform = `translateX(${on.offsetLeft}px)`; pill.style.width = `${on.offsetWidth}px` } }
  measurePill()
  document.fonts && document.fonts.ready.then(measurePill)
  addEventListener("resize", measurePill)
  const header = $("[data-site-header]")
  const onScroll = () => header && header.classList.toggle("is-scrolled", scrollY > 4)
  onScroll()
  addEventListener("scroll", onScroll, { passive: true })

  // ——— reveal: anything marked data-reveal fades and rises in the first time it is seen ———
  const rev = $$("[data-reveal]:not(.is-in)")
  if (!("IntersectionObserver" in window)) rev.forEach((e) => e.classList.add("is-in"))
  else {
    const io = new IntersectionObserver((es) => { for (const en of es) if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target) } }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 })
    rev.forEach((e) => io.observe(e))
  }

  // ——— numbers that count up the first time they scroll into view ———
  if (!reduce) $$(".stat-tile dd > span.tnum").forEach((el) => {
    const to = Number(el.textContent.replace(/\D/g, ""))
    if (!to) return
    el.textContent = "0"
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 1400)
        el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString("vi-VN")
        if (p < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    io.observe(el)
  })

  // ——— category chips: the pill slides to the category on screen ———
  const catBar = $(".cat-nav > div")
  if (catBar) {
    const chips = $$(".cat-nav__chip", catBar)
    const cp = document.createElement("span")
    cp.className = "cat-nav__pill"
    cp.setAttribute("aria-hidden", "true")
    catBar.prepend(cp)
    let active = chips[0] && chips[0].dataset.cat
    const place = () => {
      const el = chips.find((c) => c.dataset.cat === active)
      chips.forEach((c) => { const is = c === el; c.classList.toggle("is-on", is); if (is) c.setAttribute("aria-current", "true"); else c.removeAttribute("aria-current") })
      if (el) { cp.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`; cp.style.width = `${el.offsetWidth}px`; cp.style.height = `${el.offsetHeight}px` }
    }
    place()
    document.fonts && document.fonts.ready.then(place)
    addEventListener("resize", place)
    const secs = chips.map((c) => document.getElementById(`cat-${c.dataset.cat}`)).filter(Boolean)
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (vis[0]) { active = vis[0].target.id.slice(4); place() }
    }, { rootMargin: "-30% 0px -60% 0px" })
    secs.forEach((s) => io.observe(s))
  }

  // ——— progress made in this browser ———
  const readDone = () => { try { return new Set(JSON.parse(localStorage.getItem("atlas-done") || "[]")) } catch { return new Set() } }
  const readLast = () => { try { return JSON.parse(localStorage.getItem("atlas-last") || "null") } catch { return null } }
  function progress() {
    const done = readDone()
    const count = (attr) => { const ids = attr.split(",").filter(Boolean); return [ids.filter((i) => done.has(i)).length, ids.length] }
    $$("[data-progress]").forEach((el) => {
      const [n, t] = count(el.dataset.progress)
      const bar = $("[data-progress-bar]", el), txt = $("[data-progress-text]", el)
      if (bar) bar.style.width = `${(n / Math.max(1, t)) * 100}%`
      if (txt) txt.textContent = `${n}/${t}`
    })
    $$("[data-done-count]").forEach((el) => { el.textContent = String(count(el.dataset.doneCount)[0]) })
    $$("[data-ring]").forEach((el) => {
      const [n, t] = count(el.dataset.ring)
      const C = 2 * Math.PI * 22
      const arc = $("[data-ring-arc]", el), txt = $("[data-ring-text]", el)
      if (arc) arc.setAttribute("stroke-dasharray", `${((C * n) / Math.max(1, t)).toFixed(1)} ${C.toFixed(1)}`)
      if (txt) txt.textContent = `${n}/${t}`
    })
    $$("[data-done-mark]").forEach((el) => { el.hidden = !done.has(el.dataset.doneMark) })
    const last = readLast()
    $$("[data-continue]").forEach((el) => {
      const ids = el.dataset.continue.split(",")
      if (!last || !ids.includes(last.id)) return
      el.href = `${ROOT}learn/${last.id}.html#${last.step + 1}`
      const lab = $("[data-continue-label]", el), tt = $("[data-continue-title]", el)
      if (lab) lab.textContent = "Học tiếp"
      if (tt) { tt.textContent = last.title; tt.hidden = false }
    })
    // the module rail on a course page: n/total per module
    $$('nav[aria-label="Các module"] a[href^="#"]').forEach((a) => {
      const sec = document.getElementById(a.getAttribute("href").slice(1))
      if (!sec) return
      const ids = $$(".lesson-card", sec).map((c) => (c.getAttribute("href") || "").match(/learn\/([^/.]+)\.html/)).filter(Boolean).map((m) => m[1])
      const n = ids.filter((i) => done.has(i)).length
      const t = $$("span.tnum", a).pop()
      if (t) t.textContent = `${n}/${ids.length} bài`
    })
  }
  progress()
  addEventListener("atlas-progress", progress)
  addEventListener("storage", progress)

  // ——— module rail: the module on screen is lit, a line fills as the course scrolls ———
  const rail = $('nav[aria-label="Các module"]')
  if (rail) {
    const links = $$('a[href^="#"]', rail)
    const fill = $$("span.origin-top", rail)[0]
    const secs = links.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean)
    const setActive = (id) => links.forEach((a) => {
      const is = a.getAttribute("href") === `#${id}`
      a.classList.toggle("bg-card", is); a.classList.toggle("shadow-panel", is); a.classList.toggle("hover:bg-card/70", !is)
      if (is) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current")
      const badge = a.querySelector("span.relative.z-10")
      if (badge) {
        badge.classList.toggle("scale-110", is)
        const tone = ((badge.getAttribute("style") || "").match(/--([a-z]+)-t/) || [])[1] || "blue"
        badge.style.boxShadow = is ? `0 0 0 3px var(--background), 0 0 0 5px var(--${tone}-r)` : "0 0 0 3px var(--background)"
      }
      const title = a.querySelector(".line-clamp-2")
      if (title) { title.classList.toggle("text-foreground", is); title.classList.toggle("text-text-2", !is) }
    })
    if (secs[0]) setActive(secs[0].id)
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (vis[0]) setActive(vis[0].target.id)
    }, { rootMargin: "-30% 0px -60% 0px" })
    secs.forEach((s) => io.observe(s))
    let raf = 0
    const onS = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const first = secs[0], last = secs[secs.length - 1]
        if (!first || !last || !fill) return
        const top = first.getBoundingClientRect().top + scrollY
        const bottom = last.getBoundingClientRect().bottom + scrollY
        const p = (scrollY + innerHeight * 0.45 - top) / Math.max(1, bottom - top)
        fill.style.transform = `scaleY(${Math.min(1, Math.max(0, p)).toFixed(4)})`
      })
    }
    onS()
    addEventListener("scroll", onS, { passive: true })
  }

  // ——— course map: platforms rise, lessons drop on, a light travels the route; hover lifts one ———
  const map = $('svg[aria-label="Bản đồ các module của khóa học"]')
  if (map && window.gsap) {
    if (window.MotionPathPlugin) gsap.registerPlugin(MotionPathPlugin)
    const q = (s) => [...map.querySelectorAll(s)]
    if (!reduce) {
      const tl = gsap.timeline({ delay: 0.15 })
      tl.from(q(".map-plat"), { y: 70, opacity: 0, duration: 0.8, ease: "back.out(1.4)", stagger: 0.09 })
        .from(q(".map-lesson"), { y: -18, opacity: 0, duration: 0.35, ease: "back.out(2.4)", stagger: 0.012 }, "-=0.35")
        .from(q(".map-num"), { y: 8, opacity: 0, duration: 0.3, stagger: 0.05 }, "-=0.4")
        .fromTo(q(".map-route"), { strokeDashoffset: 900 }, { strokeDashoffset: 0, duration: 1.4, ease: "power2.inOut" }, "-=0.6")
      const dot = q(".map-dot")[0], route = q(".map-route-path")[0]
      if (dot && route) {
        tl.set(dot, { opacity: 1 }, "-=0.3")
        gsap.to(dot, { motionPath: { path: route, align: route, alignOrigin: [0.5, 0.5] }, duration: Math.max(4, q(".map-plat").length * 0.9), ease: "none", repeat: -1, delay: tl.duration() - 0.3 })
      }
    }
    // the platforms are drawn last-first; the numbers first-first
    const plats = q("a").reverse(), nums = q("g.map-num")
    plats.forEach((a, i) => {
      const lift = a.querySelector(".map-plat > g"), num = nums[i] && nums[i].firstElementChild
      const title = (a.getAttribute("aria-label") || "").replace(/^Module [^:]+:\s*/, "")
      let tip = null
      const enter = () => {
        if (lift) lift.style.transform = "translateY(-8px)"
        if (num) {
          num.style.transform = "translateY(-8px)"
          const t = title.length > 40 ? title.slice(0, 39) + "…" : title
          tip = document.createElementNS("http://www.w3.org/2000/svg", "g")
          tip.setAttribute("transform", "translate(0,-24)")
          tip.innerHTML = `<rect x="${-Math.min(150, title.length * 3.6 + 14)}" y="-16" width="${Math.min(300, title.length * 7.2 + 28)}" height="26" rx="8" fill="#0f172a"></rect><text y="1.5" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${esc(t)}</text>`
          num.appendChild(tip)
        }
      }
      const leave = () => { if (lift) lift.style.transform = "translateY(0px)"; if (num) num.style.transform = "translateY(0px)"; if (tip) { tip.remove(); tip = null } }
      a.addEventListener("mouseenter", enter); a.addEventListener("mouseleave", leave)
      a.addEventListener("focus", enter); a.addEventListener("blur", leave)
    })
  }

  // ——— footer: rises when seen; a building is a link to its course ———
  const foot = $(".site-footer")
  if (foot) {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { foot.classList.add("is-in"); io.disconnect() } }, { threshold: 0.15 })
    io.observe(foot)
    const up = $$('a[href="#top"]', foot)[0]
    up && up.addEventListener("click", (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }) })
    $$("button.footer-link", foot).forEach((b) => b.addEventListener("click", () => openSearch()))
  }

  // ——— search (⌘K) ———
  const box = $("[data-search]"), input = $("[data-search-input]"), list = $("[data-search-list]")
  const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase()
  const index = ((window.__CATALOG && window.__CATALOG.search) || []).map((l) => ({ l, vi: fold(l.vi), all: fold(`${l.vi} ${l.en} ${l.id} ${l.mod}`) }))
  let sel = 0, results = []
  function show() {
    const words = fold(input.value).split(/\s+/).filter(Boolean)
    results = !words.length ? index.slice(0, 40).map((x) => x.l) : index.filter((x) => words.every((w) => x.all.includes(w)))
      .sort((a, b) => Number(!words.every((w) => a.vi.includes(w))) - Number(!words.every((w) => b.vi.includes(w)))).slice(0, 40).map((x) => x.l)
    sel = Math.min(sel, Math.max(0, results.length - 1))
    list.innerHTML = results.length
      ? results.map((l, i) => `<li role="option" aria-selected="${i === sel}"><a href="${ROOT}learn/${l.id}.html#1" class="sd__item${i === sel ? " is-sel" : ""}" data-i="${i}"><span class="flex min-w-0 flex-1 flex-col"><span class="truncate">${esc(l.vi)}</span><span class="truncate text-xs text-muted-foreground">${esc(l.mod)}</span></span>${l.voiced ? '<span class="mt-1 size-1.5 shrink-0 rounded-full bg-ember" aria-label="có giọng đọc"></span>' : ""}</a></li>`).join("")
      : `<li class="sd__empty">Không có bài nào khớp</li>`
  }
  function openSearch() { if (!box) return; box.hidden = false; requestAnimationFrame(() => box.classList.add("is-open")); input.value = ""; sel = 0; show(); input.focus() }
  function closeSearch() { if (!box) return; box.classList.remove("is-open"); box.hidden = true }
  if (box) {
    $$("[data-open-search]").forEach((b) => b.addEventListener("click", openSearch))
    $$("[data-search-close]").forEach((b) => b.addEventListener("click", closeSearch))
    input.addEventListener("input", () => { sel = 0; show() })
    list.addEventListener("mousemove", (e) => { const a = e.target.closest("[data-i]"); if (a && Number(a.dataset.i) !== sel) { sel = Number(a.dataset.i); $$(".sd__item", list).forEach((x, i) => x.classList.toggle("is-sel", i === sel)) } })
    addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); box.hidden ? openSearch() : closeSearch(); return }
      if (box.hidden) return
      if (e.key === "Escape") closeSearch()
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        sel = Math.max(0, Math.min(results.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)))
        $$(".sd__item", list).forEach((x, i) => x.classList.toggle("is-sel", i === sel))
        const cur = $$(".sd__item", list)[sel]; cur && cur.scrollIntoView({ block: "nearest" })
      } else if (e.key === "Enter" && results[sel]) { e.preventDefault(); location.href = `${ROOT}learn/${results[sel].id}.html#1` }
    })
  }
})()
