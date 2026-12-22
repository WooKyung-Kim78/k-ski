import React, { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { QuotePage } from './reservation/QuotePage'
import './index.css'
import './site.css'

// Bootstrap (used only by the admin forms) lives in this lazy chunk so the public site never loads it.
const AdminApp = lazy(() => import('./admin/AdminApp').then(module => ({ default: module.AdminApp })))

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

const routeOf = () => window.location.hash.startsWith('#/admin') ? 'admin' : window.location.hash.startsWith('#/quote') ? 'quote' : 'site'

// The admin page lives at #/admin and the phone quote page at #/quote so the static host needs no rewrite rules.
function Root() {
  // The server snapshot is only used while hydrating the pre-rendered public site.
  const route = useSyncExternalStore(subscribe, routeOf, () => 'site')
  const isAdmin = route === 'admin'
  const wasAdmin = useRef(isAdmin)

  useEffect(() => {
    // The pre-rendered site stays hidden (see index.html) while the quote or admin page loads.
    document.documentElement.removeAttribute('data-route')
  }, [])

  useEffect(() => {
    // Once Bootstrap's CSS has been loaded it cannot be unloaded, so leaving the admin page reloads the site.
    if (wasAdmin.current && !isAdmin) window.location.reload()
    wasAdmin.current = isAdmin
  }, [isAdmin])

  if (isAdmin) return <Suspense fallback={null}><AdminApp /></Suspense>
  return route === 'quote' ? <QuotePage /> : <App />
}

const container = document.getElementById('root')!
const app = (
  <React.StrictMode>
    <Root />
  </React.StrictMode>
)

// index.html carries the pre-rendered site (scripts/prerender.mjs). Pick it up only when the public site is what was asked for.
if (container.hasChildNodes() && routeOf() === 'site') ReactDOM.hydrateRoot(container, app)
else {
  container.replaceChildren()
  ReactDOM.createRoot(container).render(app)
}
