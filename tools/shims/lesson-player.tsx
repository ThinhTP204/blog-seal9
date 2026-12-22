// The player is drawn in the browser by assets/js/player.js; the page carries the header
// atlas renders above it, so it reads the same before the script runs.
export function LessonPlayer({ header }: { header?: unknown }) {
  return <div className="grid min-w-0 gap-4 pb-20 lg:pb-0 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_420px]" data-player><template data-player-header>{header}</template></div>
}
