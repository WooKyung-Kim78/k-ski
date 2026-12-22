import { renderToString } from 'react-dom/server'
import App from './App'

// Used at build time (scripts/prerender.mjs) to put the site's text into index.html for search engines.
export function render() {
  return renderToString(<App />)
}
