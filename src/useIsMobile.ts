import { useSyncExternalStore } from 'react'

const query = '(max-width: 720px)'

export function useIsMobile() {
  return useSyncExternalStore(
    onChange => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

// False while the pre-rendered HTML is built and during hydration, true afterwards in the browser.
// Use it for content that depends on the current date or the visitor's device.
export function useHydrated() {
  return useSyncExternalStore(() => () => {}, () => true, () => false)
}
