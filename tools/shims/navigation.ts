const g = globalThis as any
export const usePathname = () => g.__PATH ?? "/"
export const useSearchParams = () => new URLSearchParams()
export const useRouter = () => ({ push() {}, replace() {}, prefetch() {}, back() {}, refresh() {} })
export function notFound(): never { throw new Error("notFound") }
export function redirect(): never { throw new Error("redirect") }
