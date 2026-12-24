// A small server for this computer only. It builds a book again when a file of it changed since the last page.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildBooks, isBroken, stampOf } from './build.js'
import { brokenHtml } from './render.js'

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif' }

const program = fileURLToPath(import.meta.url)
const builtAt = fs.statSync(program).mtimeMs

export async function startServer({ port, folders, output, onProblems = () => {} }) {
  let books = []
  let stamp = ''
  let building = null

  const refresh = () =>
    (building ??= (async () => {
      const now = stampAll(folders(), books)
      if (now === stamp) return
      books = await buildBooks(folders(), folders(), output)
      books.forEach(onProblems)
      stamp = stampAll(folders(), books)
    })().finally(() => (building = null)))

  const server = http.createServer(async (request, response) => {
    const send = (status, body = '', type = 'text/plain') => response.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(body)
    try {
      // Only this computer's own pages: another website must not reach the code through the browser.
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '')) return send(403)
      const url = new URL(request.url, 'http://localhost')
      if (request.method === 'POST' && url.pathname === '/open') return send(openEditor(request, url, books) ? 204 : 403)
      if (request.method !== 'GET') return send(405)

      const name = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html')
      if (name.endsWith('.html') && (fs.statSync(program, { throwIfNoEntry: false })?.mtimeMs ?? builtAt) !== builtAt) {
        response.setHeader('refresh', '1')
        send(200, 'Codebook was updated and starts again.')
        return restart(server)
      }
      if (name.endsWith('.html')) await refresh()
      const book = books.find((each) => name.startsWith(`/${each.slug}/`))
      if (book && isBroken(book) && name.endsWith('.html')) return send(200, brokenHtml(book), types['.html'])
      const file = path.join(output, path.normalize(name))
      if (!file.startsWith(output + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return send(404, 'There is no such page.')
      const body = fs.readFileSync(file)
      send(200, name.endsWith('.html') ? body.toString().replace('<html ', '<html data-served ') : body, types[path.extname(name)] ?? 'application/octet-stream')
    } catch (error) {
      console.error(error)
      send(500, 'The book could not be built. The terminal says why.')
    }
  })

  await refresh()
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  console.log(`\nReading at http://localhost:${server.address().port}`)
  return server
}

// The same command again, now with the new program. This one stays, only to pass on Ctrl+C and the way it ended.
function restart(server) {
  if (!server.listening) return
  server.close(() => spawn(process.execPath, [...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0)))
  server.closeIdleConnections()
  setTimeout(() => server.closeAllConnections(), 100)
}

const stampAll = (folders, books) => JSON.stringify(folders.map((folder) => stampOf(folder, books.find((book) => book.folder === folder))))

function openEditor(request, url, books) {
  if (request.headers['sec-fetch-site'] !== 'same-origin') return false
  const book = books.find((each) => each.slug === url.searchParams.get('book'))
  const file = book?.project?.files.get(url.searchParams.get('file'))
  const line = Number(url.searchParams.get('line'))
  if (!file || !Number.isInteger(line)) return false
  const editor = process.env.CODEBOOK_EDITOR ?? (file.name.endsWith('.go') ? 'goland' : 'phpstorm')
  const target = path.join(book.root, file.name)
  const argument = /^(code|cursor|codium|zed)$/.test(path.basename(editor)) ? ['-g', `${target}:${line}`] : ['--line', String(line), target]
  execFile(editor, argument, (error) => error && console.error(`${editor} could not be opened: ${error.message}. Set CODEBOOK_EDITOR to your editor.`))
  return true
}
