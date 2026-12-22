// The lesson sidebar is drawn in the browser by assets/js/player.js (it is interactive);
// the page only carries its frame.
import { PanelLeft } from "lucide-react"

export type SidebarData = unknown
export function SidebarProvider({ children }: { data: unknown; children: unknown }) { return <>{children}</> }
export function LessonSidebar() {
  return <aside className="panel hidden h-full min-h-0 overflow-hidden xl:block" data-sidebar />
}
export function LessonSidebarDrawer() {
  return <button type="button" className="tool xl:hidden" data-open-toc><PanelLeft className="size-4" /> Mục lục</button>
}
