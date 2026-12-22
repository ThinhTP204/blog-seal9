// The pure drawing and layout code of the atlas stage, compiled for the browser: every entity,
// label, bubble and flow pill renders to an SVG string, so assets/js/stage.js can place and
// animate them with GSAP. Also the lesson text helpers and the icons the player uses.
import { createElement, render } from "../rt/react"
import { EntityBody, FlowPill, HeadStack, NameLabel, SayBubble } from "@/components/stage/entity"
import { boxOf, ES, flowColor, iso, packetColor, project, tc } from "@/components/stage/geometry"
import { fitLayout, FS, union, waypoints } from "@/components/stage/layout"
import { stepInMode } from "@/lib/localize"
import { buildNarration, estimateTimings, segmentForPos } from "@/lib/narration"
import { captionAt, CHAPTER, FLOW_LABEL, fmtTime, LEVEL, safeHtml, splitTitle } from "@/lib/text"
import {
  ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Cloud, GraduationCap, Lightbulb,
  ListOrdered, Maximize2, Minimize2, Minus, Pause, Play, Plus, RefreshCw, RotateCcw, ScanSearch, TriangleAlert, Volume2, Wand, X,
} from "lucide-react"

const ICONS: Record<string, any> = {
  ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Cloud, GraduationCap, Lightbulb,
  ListOrdered, Maximize2, Minimize2, Minus, Pause, Play, Plus, RefreshCw, RotateCcw, ScanSearch, TriangleAlert, Volume2, Wand, X,
}

/** An icon as markup: icon("Play", "size-4 fill-current"). */
const icon = (name: string, className = "", props: Record<string, unknown> = {}) => render(createElement(ICONS[name], { className, ...props }))
const svg = (C: any, props: any) => render(createElement(C, props))

;(window as any).StageKit = {
  render, createElement, icon,
  entityBody: (p: any) => svg(EntityBody, p),
  nameLabel: (p: any) => svg(NameLabel, p),
  headStack: (p: any) => svg(HeadStack, p),
  sayBubble: (p: any) => svg(SayBubble, p),
  flowPill: (p: any) => svg(FlowPill, p),
  boxOf, ES, flowColor, iso, packetColor, project, tc,
  fitLayout, FS, union, waypoints,
  stepInMode, buildNarration, estimateTimings, segmentForPos,
  captionAt, CHAPTER, FLOW_LABEL, fmtTime, LEVEL, safeHtml, splitTitle,
}
