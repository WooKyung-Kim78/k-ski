import React, { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './site.css'

// Bootstrap (used only by the admin forms) lives in this lazy chunk so the public site never loads it.
const AdminApp = lazy(() => import('./admin/AdminApp').then(module => ({ default: module.AdminApp })))

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// The admin page lives at #/admin so the static host needs no rewrite rules.
function Root() {
  const isAdmin = useSyncExternalStore(subscribe, () => window.location.hash.startsWith('#/admin'))
  const wasAdmin = useRef(isAdmin)

  useEffect(() => {
    // Once Bootstrap's CSS has been loaded it cannot be unloaded, so leaving the admin page reloads the site.
    if (wasAdmin.current && !isAdmin) window.location.reload()
    wasAdmin.current = isAdmin
  }, [isAdmin])

  return isAdmin ? <Suspense fallback={null}><AdminApp /></Suspense> : <App />
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)
