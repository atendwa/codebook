// Colours a whole file once, then cuts lines out of it, so a method keeps the colours it has inside its class.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCssVariablesTheme, createHighlighterCore } from 'shiki/core'
import { createOnigurumaEngine } from 'shiki/engine/oniguruma'
import { digest } from './project.js'

// Named one by one, so that only these are in the bundle.
const grammars = {
  php: () => import('shiki/langs/php.mjs'), blade: () => import('shiki/langs/blade.mjs'), go: () => import('shiki/langs/go.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'), typescript: () => import('shiki/langs/typescript.mjs'), jsx: () => import('shiki/langs/jsx.mjs'), tsx: () => import('shiki/langs/tsx.mjs'), vue: () => import('shiki/langs/vue.mjs'), svelte: () => import('shiki/langs/svelte.mjs'),
  html: () => import('shiki/langs/html.mjs'), css: () => import('shiki/langs/css.mjs'), sql: () => import('shiki/langs/sql.mjs'), bash: () => import('shiki/langs/bash.mjs'),
  json: () => import('shiki/langs/json.mjs'), yaml: () => import('shiki/langs/yaml.mjs'), toml: () => import('shiki/langs/toml.mjs'), ini: () => import('shiki/langs/ini.mjs'), xml: () => import('shiki/langs/xml.mjs'), dotenv: () => import('shiki/langs/dotenv.mjs'),
  docker: () => import('shiki/langs/docker.mjs'), make: () => import('shiki/langs/make.mjs'), systemd: () => import('shiki/langs/systemd.mjs'), nginx: () => import('shiki/langs/nginx.mjs'), diff: () => import('shiki/langs/diff.mjs'),
  python: () => import('shiki/langs/python.mjs'), dart: () => import('shiki/langs/dart.mjs'), kotlin: () => import('shiki/langs/kotlin.mjs'), markdown: () => import('shiki/langs/markdown.mjs'),
}
const special = { js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', yml: 'yaml', sh: 'bash', shell: 'bash', py: 'python', kt: 'kotlin', md: 'markdown', dockerfile: 'docker', neon: 'yaml', service: 'systemd', timer: 'systemd', conf: 'ini', mod: 'go', Makefile: 'make', Dockerfile: 'docker', env: 'dotenv' }
const theme = createCssVariablesTheme({ name: 'codebook', variablePrefix: '', fontStyle: false })
const highlighter = await createHighlighterCore({ themes: [theme], langs: [], engine: createOnigurumaEngine(import('shiki/wasm')) })
const coloured = new WeakMap()
// Link targets inside a book are written from its top folder. The page that uses them replaces this with the way back up.
export const TOP = '\u0001'

export const esc = (text) => String(text).replace(/[&<>"']/g, (each) => `&#${each.charCodeAt(0)};`)

export function languageOf(name) {
  const base = path.basename(name)
  const found = base.endsWith('.blade.php') ? 'blade' : (special[base] ?? special[base.split('.').at(-1)] ?? base.split('.').at(-1).toLowerCase())
  return Object.hasOwn(grammars, found) ? found : 'text'
}

// Colouring is the slowest step by far and depends only on the text, so the answer is kept. This folder can be deleted at any time.
const cache = process.env.CODEBOOK_CACHE ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), '.cache')
fs.mkdirSync(cache, { recursive: true })

// For each line, the length and colour of each piece of it.
async function pieces(text, language) {
  const file = path.join(cache, `${digest(`${language}\0${text}`)}.json`)
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'))
  if (language !== 'text' && !highlighter.getLoadedLanguages().includes(language)) await highlighter.loadLanguage(grammars[language]())
  const lines = highlighter.codeToTokensBase(text, { lang: language, theme: 'codebook' }).map((line) => line.map((token) => [token.content.length, token.color?.match(/token-([\w-]+)/)?.[1]]))
  fs.writeFileSync(`${file}.${process.pid}`, JSON.stringify(lines))
  fs.renameSync(`${file}.${process.pid}`, file)
  return lines
}

async function tokens(text, language) {
  const lines = text.split('\n')
  let offset = 0
  return (await pieces(text, language)).map((line, index) => {
    let position = 0
    const found = line.map(([length, name]) => ({ content: lines[index].slice(position, (position += length)), offset: offset + position - length, name }))
    offset += lines[index].length + 1
    return found
  })
}

const piece = (text, name) => (name ? `<span class="${name}">${esc(text)}</span>` : esc(text))

export async function snippet(text, language) {
  const lines = await tokens(text.replace(/\n$/, ''), languageOf(`x.${language || 'text'}`))
  return lines.map((line) => line.map((token) => piece(token.content, token.name)).join('')).join('\n')
}

// The lines of a file as HTML, with a link on every name the project knows.
export async function linesOf(file) {
  if (!coloured.has(file)) coloured.set(file, tokens(file.text, languageOf(file.name)).then((lines) => lines.map((line) => lineHtml(line, file))))
  return coloured.get(file)
}

function lineHtml(line, file) {
  const written = line.map((token) => token.content).join('')
  const blank = written.match(/^\s*/)[0]
  let html = ''
  let skip = blank.length
  for (const token of line) {
    const dropped = Math.min(skip, token.content.length)
    skip -= dropped
    let position = token.offset + dropped
    const end = token.offset + token.content.length
    const { name } = token
    for (const use of usesBetween(file, position, end)) {
      if (use.start > position) html += piece(file.text.slice(position, use.start), name)
      const stop = Math.min(use.end, end)
      html += `<a class="${use.isCertain ? 'use' : 'use maybe'}" data-s="${use.target.index}" href="${TOP}${codePage(use.target.file)}#${esc(use.target.id)}">${piece(file.text.slice(Math.max(use.start, position), stop), name)}</a>`
      position = stop
    }
    if (position < end) html += piece(file.text.slice(position, end), name)
  }
  return { html, indent: blank.replaceAll('\t', '    ').length }
}

function usesBetween(file, start, end) {
  if (!file.uses.length || start >= end) return []
  let low = 0
  let high = file.uses.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (file.uses[middle].end <= start) low = middle + 1
    else high = middle
  }
  const found = []
  for (; low < file.uses.length && file.uses[low].start < end; low++) if (!file.uses[low].target.file.isSecret) found.push(file.uses[low])
  return found
}

export const codePage = (file) => `code/${file.name.split('/').map(encodeURIComponent).join('/')}.html`
