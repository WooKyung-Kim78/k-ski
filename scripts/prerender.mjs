import { readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Renders the public site once and writes the HTML into dist/index.html, so crawlers can read the text
// without running JavaScript. The browser then hydrates the same markup (src/main.tsx).
const marker = '<div id="root"></div>'
const indexFile = resolve('dist/index.html')
const serverDir = resolve('dist-ssr')

const { render } = await import(pathToFileURL(resolve(serverDir, 'entry-server.js')).href)
const template = await readFile(indexFile, 'utf8')
if (!template.includes(marker)) throw new Error(`${marker} not found in dist/index.html`)

const html = render()
if (!html.includes('<h1')) throw new Error('The pre-rendered page has no <h1>; the server render failed.')
await writeFile(indexFile, template.replace(marker, () => `<div id="root">${html}</div>`))
await rm(serverDir, { recursive: true, force: true })
console.log(`Pre-rendered ${html.length.toLocaleString()} characters into dist/index.html`)
