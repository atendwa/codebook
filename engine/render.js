// Turns a book that was read and checked into web pages. Everything from a project or a chapter is escaped here.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { asideTitle, markdown, packagesOf, resolveLink } from './book.js'
import { TOP, codePage, esc, linesOf, snippet } from './highlight.js'
import { sections } from './inventory.js'
import { digest } from './project.js'
import { drawMap } from './map.js'

const tool = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const illustrated = /^(go|php|js|ts|jsx|tsx|vue|py|python|dart|kotlin|javascript|typescript|blade)$/

const icon = (name) => `<svg class="icon icon-${name}" aria-hidden="true"><use href="#i-${name}"/></svg>`
// Inside every page, because a browser does not load a separate file of icons when the book is opened from a folder.
const icons = fs.readFileSync(path.join(tool, 'assets/icons.svg'), 'utf8').trim()
const asideIcons = { try: 'try', why: 'idea', careful: 'alert', security: 'shield' }
const colorOf = (book) => book.color ?? (book.mode === 'documentation' ? 'blue' : 'iris')
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

// Writes only what differs and removes pages that no longer exist.
export function writeSite(folder, pages) {
  const old = fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((each) => each.isFile()).map((each) => path.relative(folder, path.join(each.parentPath, each.name))) : []
  for (const name of old) if (!pages.has(name)) fs.rmSync(path.join(folder, name))
  for (const [name, contents] of pages) {
    const target = path.join(folder, name)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    if (!fs.existsSync(target) || !fs.readFileSync(target).equals(Buffer.from(contents))) fs.writeFileSync(target, contents)
  }
}

// Read once, at the start: a reader that keeps running must never serve its own pages with the styles of a newer version.
const shared = new Map(['style.css', 'app.js', 'grid.js', 'book.svg', 'text.woff2', 'text-italic.woff2', 'code.woff2'].map((name) => [name, fs.readFileSync(path.join(tool, 'assets', name))]))
// In the address, so that a browser cannot keep an old one either.
const version = digest(shared.get('style.css') + shared.get('app.js') + shared.get('grid.js'))
export const sharedFiles = () => shared

export async function renderBook(book) {
  const pages = new Map()
  const { project } = book
  project.symbols.forEach((symbol, index) => (symbol.index = index))
  const explained = chaptersBySymbol(book)
  const add = (name, title, main, options) => pages.set(name, page(book, name, title, main, options))

  const articles = []
  for (const [index, chapter] of book.chapters.entries()) {
    const article = (await chapterHtml(book, chapter)).replace(/<\/article>$/, `${await questionsHtml(book, chapter)}</article>`)
    articles.push(article)
    add(`${chapter.slug}.html`, chapter.title, `<div>${article}${chapterFooter(book, index)}</div>${tocHtml([...chapter.headings, ...(chapter.questions.length ? [{ id: 'questions', text: 'Did it stick?', level: 2 }] : [])])}`, { chapter })
  }
  add('index.html', book.title, homeHtml(book), { wide: true })
  add('quiz.html', 'Test yourself', await testHtml(book))
  if (hasFacts(book)) add('facts.html', 'At a glance', factsHtml(book))
  add('ideas.html', 'Ideas', ideasHtml(book))
  add('code.html', 'The code', codeIndexHtml(book, explained))
  add('print.html', `${book.title}, for printing`, `<div class="whole"><header class="opening"><h1>${esc(book.title)}</h1><p class="summary">${esc(book.summary ?? '')}</p></header>${articles.join('')}<p class="home-end">${markButton(book)}</p></div>`)
  for (const file of project.files.values()) if (!file.isSecret) add(decodeURIComponent(codePage(file)), file.name, await fileHtml(file, explained))
  pages.set('data.js', `window.BOOK=${JSON.stringify(dataOf(book, explained))}`)
  if (fs.existsSync(book.images)) for (const name of fs.readdirSync(book.images)) if (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(name)) pages.set(`images/${name}`, fs.readFileSync(path.join(book.images, name)))

  return pages
}

function chaptersBySymbol(book) {
  const explained = new Map()
  for (const chapter of book.chapters) {
    const targets = [...chapter.shown.values(), ...chapter.steps]
    for (const { file, symbol } of targets) {
      const key = symbol ?? file
      if (!explained.get(key)?.includes(chapter)) explained.set(key, [...(explained.get(key) ?? []), chapter])
    }
  }
  return explained
}

function dataOf(book, explained) {
  const number = new Map(book.chapters.map((chapter, index) => [chapter, index]))
  return {
    slug: book.slug,
    chapters: book.chapters.map((chapter) => ({ slug: chapter.slug, title: chapter.title, summary: chapter.summary, hash: chapter.hash, text: plainText(chapter.body) })),
    ideas: [...book.ideas].map(([idea, chapter]) => [ideaName(idea), chapter.slug]),
    // id, file, line, signature, comment, chapters, uses (a negative number is a guess: -1 - index)
    symbols: book.project.symbols.map((symbol) =>
      symbol.file.isSecret
        ? 0
        : [symbol.id, symbol.file.name, symbol.line, symbol.signature.slice(0, 300), symbol.doc.slice(0, 400), (explained.get(symbol) ?? []).map((chapter) => number.get(chapter)), [...symbol.uses].map(([target, isCertain]) => (isCertain ? target.index : -1 - target.index))],
    ),
  }
}

const plainText = (body) => body.replace(/```(codebook|quiz)[\s\S]*?```/g, ' ').replace(/\]\([^)]*\)/g, ' ').replace(/[`*#>|[\]]|:?-{3,}:?/g, ' ').replace(/\s+/g, ' ').trim()
const ideaName = (idea) => (idea.charAt(0).toUpperCase() + idea.slice(1)).replaceAll('-', ' ')

function page(book, name, title, main, { chapter, wide = false } = {}) {
  const up = '../'.repeat(name.split('/').length - 1)
  const nav = book.parts
    .map((part) => {
      const chapters = book.chapters.filter((each) => part.chapters.includes(each.slug))
      const isOpen = chapter ? chapters.includes(chapter) : part === book.parts[0]
      return `<details data-part="${esc(part.title)}"${isOpen ? ' open' : ''}${chapters.includes(chapter) ? ' data-here' : ''}><summary>${icon('chevron')}<span>${esc(part.title)}</span><small data-count></small></summary><ul>${chapters.map((each) => `<li><a href="${TOP}${each.slug}.html" data-chapter="${each.slug}"${each === chapter ? ' aria-current="page"' : ''}>${esc(each.title)}</a></li>`).join('')}</ul></details>`
    })
    .join('')
  const hasCode = chapter?.scenes.some((scene) => scene.shown)
  const current = (file) => (name === file ? ' aria-current="page"' : '')
  const isFile = name.startsWith('code/')
  const html = `<!doctype html>
<html lang="en" data-color="${colorOf(book)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${title === book.title ? '' : ` | ${esc(book.title)}`}</title>
<link rel="icon" href="${TOP}../assets/book.svg" type="image/svg+xml">
<link rel="stylesheet" href="${TOP}../assets/style.css?${version}">
<script>${themeScript}</script>
</head>
<body data-top="${TOP}"${chapter ? ` data-page="${chapter.slug}"` : ''}>
${icons}
<a class="skip" href="#main">Skip to the text</a>
<header class="bar"><button data-nav aria-controls="nav" aria-label="Show or hide the contents" title="Show or hide the contents">${icon('sidebar')}</button><a class="book-title" href="${TOP}index.html"${current('index.html')}>${esc(book.title)}</a>${book.alone ? '' : `<a class="all-books" href="${TOP}../index.html">All books</a>`}${hasCode ? `<div class="layout" role="group" aria-label="Where the code is"><button data-layout="side" aria-label="Code beside the text" title="Code beside the text">${icon('side')}</button><button data-layout="stacked" aria-label="Code under the text" title="Code under the text">${icon('stacked')}</button></div>` : ''}<button class="narrow" data-search aria-label="Search">${icon('search')}</button><button data-theme aria-label="Switch between light and dark">${icon('sun')}${icon('moon')}</button></header>
<nav id="nav" popover aria-label="Contents">
<div class="nav-top"><button class="search-button" data-search>${icon('search')}<span>Search</span><kbd>/</kbd></button></div>
<div class="nav-list"><ul class="nav-first"><li><a href="${TOP}index.html"${name === 'print.html' ? ' aria-current="true"' : current('index.html')}>Overview</a></li></ul>${nav}
<ul class="nav-more">${hasFacts(book) ? `<li><a href="${TOP}facts.html"${current('facts.html')}>At a glance</a></li>` : ''}${questionCount(book) ? `<li><a href="${TOP}quiz.html"${current('quiz.html')}>Test yourself</a></li>` : ''}${book.ideas.size ? `<li><a href="${TOP}ideas.html"${current('ideas.html')}>Ideas</a></li>` : ''}<li><a href="${TOP}code.html"${current('code.html')}>The code</a>${isFile ? `<ul class="nav-here"><li><a href="#main" aria-current="page">${esc(path.basename(title)).replaceAll('.', '<wbr>.')}</a></li></ul>` : ''}</li></ul></div>
</nav>
<script>${partsScript}</script>
<main id="main"${wide ? ' class="home"' : chapter || name === 'facts.html' ? ' class="doc"' : ''}>${main}</main>
${wide ? `<script src="${TOP}../assets/grid.js?${version}"></script>` : ''}
<script src="${TOP}data.js" defer></script>
<script src="${TOP}../assets/app.js?${version}" defer></script>
</body>
</html>
`
  return (book.alone ? html.replaceAll(`${TOP}../assets/`, `${TOP}assets/`) : html).replaceAll(TOP, up)
}

// Before the first paint, so that no part of the contents opens in front of the reader.
const partsScript = `try{var o=JSON.parse(localStorage.getItem('codebook:parts'))||{};document.querySelectorAll('#nav details').forEach(function(d){if(d.dataset.part in o&&!('here' in d.dataset))d.open=o[d.dataset.part]})}catch(e){}`
const themeScript = `try{var t=localStorage.getItem('codebook:theme')}catch(e){}(function(d){d.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');try{d.layout=localStorage.getItem('codebook:layout')||'side';d.nav=localStorage.getItem('codebook:nav')||'open'}catch(e){d.layout='side'}})(document.documentElement.dataset)`

async function chapterHtml(book, chapter) {
  chapter.headings = []
  const changed = [...chapter.shown].filter(([, shown]) => shown.isChanged)
  const before = chapter.before.map((each) => `<a href="${TOP}${each.slug}.html">${esc(each.title)}</a>`)
  let html = `<article><header class="opening"><p class="part">${esc(chapter.part)} <span>${book.chapters.indexOf(chapter) + 1} of ${book.chapters.length}</span></p><h1>${esc(chapter.title)}</h1><p class="summary">${esc(chapter.summary)}</p>`
  if (before.length) html += `<p class="before">Read first: ${before.join(', ')}</p>`
  if (changed.length) html += `<p class="notice">${icon('alert')}<span>The code changed since this was written, so the text may be wrong about ${changed.map(([, { file, symbol }]) => `<code>${esc(symbol?.id ?? path.basename(file.name))}</code>`).join(', ')}.</span></p>`
  html += '</header>'
  for (const scene of chapter.scenes) html += await sceneHtml(book, chapter, scene)
  if (chapter.places?.length) html += placesHtml(chapter.places)
  return `${html}</article>`
}

async function sceneHtml(book, chapter, { before, block, after, shown, steps }) {
  const text = async (tokens) => (tokens.length ? await proseHtml(book, chapter, tokens) : '')
  if (shown) {
    return `<section class="scene has-code"><div class="before-code prose">${await text(before)}</div>${await paneHtml(shown)}<div class="after-code prose">${await text(after)}</div></section>`
  }
  let middle = ''
  if (steps?.length) {
    middle = `<ol class="path">${steps.map(({ file, symbol, note }) => `<li><p>${markdown.renderInline(note)}</p>${referenceHtml(file, symbol)}</li>`).join('')}</ol>`
  }
  if (block?.map !== undefined) middle = drawMap(packagesOf(book.project, block.map).nodes, block.map, (folder) => folderLink(book, folder))
  return `<section class="scene"><div class="prose">${await text(before)}${middle}${await text(after)}</div></section>`
}

const referenceHtml = (file, symbol) =>
  symbol
    ? `<a class="use reference" data-s="${symbol.index}" href="${TOP}${codePage(file)}#${esc(symbol.id)}"><code>${esc(symbol.id)}</code></a> <span class="where">${esc(file.name)}</span>`
    : `<a class="reference" href="${TOP}${codePage(file)}"><code>${esc(path.basename(file.name))}</code></a> <span class="where">${esc(path.dirname(file.name))}</span>`

// The only chapter about a folder, or else the list of its files, which starts with its chapters.
function folderLink(book, folder) {
  const chapters = book.chapters.filter((chapter) => [...chapter.shown.values()].some(({ file }) => file.folder === folder))
  if (chapters.length === 1) return `${TOP}${chapters[0].slug}.html`
  const first = [...book.project.files.values()].find((file) => file.folder === folder || file.folder.startsWith(`${folder}/`))
  return `${TOP}code.html#${esc(first.folder)}`
}

const lineTag = ({ html, indent }, number, { id = false, dedent = 0, marked = false } = {}) =>
  `<span class="line${marked ? ' marked' : ''}"${id ? ` id="L${number}"` : ''} style="--i:${Math.max(0, indent - dedent)}"><i>${number}</i>${html || ' '}</span>`

async function paneHtml({ file, symbol, from, to, focused, code, earlier }) {
  const lines = (await linesOf(file)).slice(from - 1, to)
  const dedent = Math.min(...lines.filter((line) => line.html).map((line) => line.indent))
  const body = lines.map((line, index) => lineTag(line, from + index, { dedent, marked: focused.has(from + index) })).join('')
  const folder = path.dirname(file.name)
  return `<figure class="pane${focused.size ? ' has-focus' : ''}"><figcaption><a href="${TOP}${codePage(file)}${symbol ? `#${esc(symbol.id)}` : ''}"><span>${esc(folder)}/</span><b>${esc(path.basename(file.name))}</b></a>${editorButton(file, symbol?.line ?? 1)}</figcaption><pre tabindex="0" aria-label="${esc(symbol?.id ?? file.name)}"><code>${body}</code></pre>${earlier ? differenceHtml(earlier, code) : ''}</figure>`
}

const editorButton = (file, line) => `<button class="editor" data-open="${esc(file.name)}" data-line="${line}" title="Open in the editor" aria-label="Open in the editor">${icon('open')}</button>`

function differenceHtml(earlier, now) {
  const rows = difference(earlier.split('\n'), now.split('\n')).map(([sign, line]) => `<span class="${sign === '+' ? 'added' : sign === '-' ? 'removed' : 'same'}">${sign} ${esc(line.replaceAll('\t', '    '))}</span>`)
  return `<details class="difference"><summary>${icon('alert')}See what changed since this was written</summary><pre tabindex="0"><code>${rows.join('')}</code></pre></details>`
}

// ponytail: compares every line with every other, fine up to a few thousand lines; use a real diff library past that.
export function difference(a, b) {
  const longest = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) longest[i][j] = a[i] === b[j] ? longest[i + 1][j + 1] + 1 : Math.max(longest[i + 1][j], longest[i][j + 1])
  const rows = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      rows.push([' ', a[i++]])
      j++
    } else if (i < a.length && (j === b.length || longest[i + 1][j] >= longest[i][j + 1])) rows.push(['-', a[i++]])
    else rows.push(['+', b[j++]])
  }
  return rows
}

function uniqueSymbol(book, text) {
  const name = text.replace(/\(\)$/, '')
  const all = /^\w+\.\w+$/.test(name) ? book.project.symbols.filter((symbol) => symbol.id === name) : []
  return all.length === 1 ? all[0] : null
}

async function proseHtml(book, chapter, tokens) {
  const near = new Map()
  for (const { symbol } of chapter.shown.values()) {
    for (const each of symbol ? [symbol, ...symbol.uses.keys()] : []) near.set(each.id, near.has(each.id) && near.get(each.id) !== each ? null : each)
  }
  const known = (text) => {
    const name = text.replace(/\(\)$/, '')
    if (near.has(name)) return near.get(name)
    return uniqueSymbol(book, name)
  }

  let html = ''
  let run = []
  const flush = () => {
    html += markdown.renderer.render(run, markdown.options, {})
    run = []
  }
  for (const [index, token] of tokens.entries()) {
    if (token.type === 'fence') {
      flush()
      if (token.meta?.items) {
        html += listHtml(token.meta)
        continue
      }
      const language = token.info.trim().split(/\s+/)[0]
      html += `<figure class="example"><pre tabindex="0"><code>${await snippet(token.content, language)}</code></pre>${illustrated.test(language) ? '<figcaption>An illustration, not code from this project</figcaption>' : ''}</figure>`
      continue
    }
    if (token.type === 'blockquote_open') {
      const inline = tokens[index + 2]
      const name = inline?.content.match(/^\[!(\w+)\]/)?.[1].toLowerCase()
      if (name) {
        flush()
        const end = tokens.findIndex((each, at) => at > index && each.type === 'blockquote_close' && each.level === token.level)
        tokens[end].tag = 'aside'
        const exercise = name === 'try' ? `<label class="done"><input type="checkbox" data-exercise="${esc(chapter.slug)}:${chapter.exercises = (chapter.exercises ?? 0) + 1}">Done</label>` : ''
        html += `<aside class="aside ${['try', 'careful', 'security', 'why'].includes(name) ? name : 'compare'}"><p class="aside-title"><span>${icon(asideIcons[name] ?? 'compare')}${esc(asideTitle(name))}</span>${exercise}</p>`
        const rest = inline.children.findIndex((each) => each.type === 'softbreak')
        inline.children = rest === -1 ? [] : inline.children.slice(rest + 1)
        continue
      }
    }
    if (token.type === 'heading_open' && token.tag === 'h1') token.tag = 'h2'
    if (token.type === 'heading_close' && token.tag === 'h1') token.tag = 'h2'
    if (token.type === 'heading_open' && token.level === 0) {
      const text = tokens[index + 1].children.map((child) => (/^(text|code_inline)$/.test(child.type) ? child.content : '')).join('')
      const id = headingId(text, chapter.headings)
      token.attrSet('id', id)
      if (/^h[23]$/.test(token.tag)) chapter.headings.push({ id, text, level: Number(token.tag[1]) })
    }
    if (token.children) linkInline(book, token, known)
    run.push(token)
  }
  flush()
  return html.replace(/<table>/g, '<div class="table"><table>').replace(/<\/table>/g, '</table></div>').replace(/<p><\/p>\n?/g, '')
}

function headingId(text, taken) {
  const id = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'part'
  const same = taken.filter((each) => each.id.replace(/-\d+$/, '') === id).length
  return same ? `${id}-${same + 1}` : id
}

const tocHtml = (headings) =>
  headings.length > 1 ? `<nav class="toc" aria-labelledby="toc"><p id="toc">On this page</p><ul>${headings.map(({ id, text, level }) => `<li><a href="#${esc(id)}"${level === 3 ? ' class="deeper"' : ''}>${esc(text)}</a></li>`).join('')}</ul></nav>` : ''

// What the chapter says something about comes first and in its order. The rest is there, but folded away.
function listHtml({ kind, noted, rest }) {
  const more = rest.length ? tableHtml(kind, rest) : ''
  if (!noted.length) return more
  return `${tableHtml(kind, noted)}${more ? `<details class="rest"><summary>${icon('chevron')}${plural(rest.length, 'other')} in the project</summary>${more}</details>` : ''}`
}

function tableHtml(kind, items) {
  const rows = items.map(({ name, symbol, file, line, fact, about, note }) => {
    const code = `<code>${esc(name)}</code>`
    const link = symbol ? `<a class="use" data-s="${symbol.index}" href="${TOP}${codePage(file)}#${esc(symbol.id)}">${code}</a>` : file ? `<a href="${TOP}${codePage(file)}#L${line}">${code}</a>` : code
    return `<tr><td>${link}${fact ? `<span class="fact">${esc(fact)}</span>` : ''}</td><td>${note ? markdown.renderInline(note) : esc(about)}</td></tr>`
  })
  return `<div class="table list"><table><thead><tr><th>${sections[kind].one}</th><th>What it is for</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
}

const hasFacts = (book) => Object.values(book.inventory).some((items) => items.length)

function factsHtml(book) {
  const notes = new Map(book.chapters.flatMap((chapter) => chapter.lists.flatMap((list) => list.noted.map((item) => [`${list.kind} ${item.name}`, item.note]))))
  const filled = Object.keys(sections).filter((kind) => book.inventory[kind].length)
  const parts = filled.map((kind) => `<section class="scene prose"><h2 id="${kind}">${sections[kind].title}</h2>${tableHtml(kind, book.inventory[kind].map((item) => ({ ...item, note: notes.get(`${kind} ${item.name}`) })))}</section>`)
  return `<div><header class="opening"><h1>At a glance</h1><p class="summary">What there is in this project, found by reading its code.</p></header>${parts.join('')}</div>${tocHtml(filled.map((kind) => ({ id: kind, text: `${sections[kind].title} (${book.inventory[kind].length})`, level: 2 })))}`
}

function linkInline(book, token, known) {
  let depth = 0
  for (const child of token.children) {
    if (child.type === 'link_close') depth--
    if (child.type === 'image') child.attrSet('src', `${TOP}images/${encodeURIComponent(path.basename(child.attrGet('src')))}`)
    if (child.type === 'link_open') {
      depth++
      const link = resolveLink(book, child.attrGet('href'))
      if (link.kind === 'chapter') child.attrSet('href', `${TOP}${link.slug}.html`)
      if (link.kind === 'code') {
        child.attrSet('href', `${TOP}${codePage(link.file)}${link.symbol ? `#${link.symbol.id}` : ''}`)
        if (link.symbol) child.attrs.push(['class', 'use'], ['data-s', String(link.symbol.index)])
      }
    }
    if (child.type === 'code_inline' && depth === 0) {
      const symbol = known(child.content)
      if (!symbol || symbol.file.isSecret) continue
      child.type = 'html_inline'
      child.content = `<a class="use" data-s="${symbol.index}" href="${TOP}${codePage(symbol.file)}#${esc(symbol.id)}"><code>${esc(child.content)}</code></a>`
    }
  }
}

function placesHtml(places) {
  const row = ({ file, line, text }) => `<li><a href="${TOP}${codePage(file)}#L${line}"><code>${esc(text)}</code></a><span class="where">${esc(file.name)}</span></li>`
  const first = places.slice(0, 6).map(row).join('')
  const rest = places.slice(6)
  return `<section class="places"><h2>Where this project does it</h2><p>${plural(places.length, 'place')}, found by reading the code.</p><ul>${first}</ul>${rest.length ? `<details><summary>Show the other ${rest.length}</summary><ul>${rest.map(row).join('')}</ul></details>` : ''}</section>`
}

const questionCount = (book) => book.chapters.reduce((sum, chapter) => sum + chapter.questions.length, 0)

async function questionsHtml(book, chapter) {
  if (!chapter.questions.length) return ''
  const questions = await Promise.all(chapter.questions.map((question) => questionHtml(book, chapter, question)))
  return `<section class="quiz"><h2 id="questions">Did it stick?</h2>${questions.join('')}</section>`
}

async function questionHtml(book, chapter, { id, ask, answers, why, shown }) {
  const buttons = answers.map(({ isRight, text, file, symbol }) => {
    const label = nameOf({ file, symbol })
    const name = `<span>${file ? esc(label) : markdown.renderInline(text)}</span>`
    // Where it is, only when two answers have the same name.
    const isTwice = file && answers.filter((other) => other.file && nameOf(other) === label).length > 1
    return `<li><button class="answer"${isRight ? ' data-right' : ''}><span class="tick">${icon('check')}${icon('cross')}</span>${name}${isTwice ? `<span class="answer-place">${esc(file.name)}</span>` : ''}</button></li>`
  })
  const right = answers.find((answer) => answer.isRight)
  const reason = markdown.parseInline(why, {})
  reason.forEach((token) => linkInline(book, token, (text) => uniqueSymbol(book, text)))
  return `<div class="question" role="group" aria-labelledby="q-${id}" data-question="${id}" data-from="${chapter.slug}"><p class="ask" id="q-${id}">${markdown.renderInline(ask)}</p>${shown ? await paneHtml(shown) : ''}<ul>${buttons.join('')}</ul><div class="verdict" aria-live="polite"></div><template><p><b></b> ${markdown.renderer.render(reason, markdown.options, {})}${right.file ? ` See ${referenceHtml(right.file, right.symbol).split(' <span')[0]}.` : ''}</p></template></div>`
}

async function testHtml(book) {
  const questions = await Promise.all(book.chapters.flatMap((chapter) => chapter.questions.map((question) => questionHtml(book, chapter, question))))
  return `<div data-test><header class="opening"><h1>Test yourself</h1><p class="summary">${plural(questions.length, 'question')} about the whole book. At the end you see which chapters to read again. Your answers stay in this browser.</p><div class="start"><button class="button" data-begin>Begin</button><button class="quiet-button" data-again hidden>Start again</button></div></header>
<section data-stage hidden><div class="test-top"><span data-count aria-live="polite"></span><div class="meter"><i></i></div></div>${questions.join('')}<div class="test-next"><button class="button" data-next hidden>Next question</button></div></section>
<section class="result" data-summary tabindex="-1" hidden></section></div>`
}

// A link that goes nowhere looks the same as one that works, so somebody has to try them all.
export function deadLinks(pages) {
  const ids = new Map([...pages].filter(([name]) => name.endsWith('.html')).map(([name, html]) => [name, new Set([...html.matchAll(/ id="([^"]*)"/g)].map(([, id]) => unescaped(id)))]))
  const dead = new Map()
  for (const [name, html] of pages) {
    if (!name.endsWith('.html')) continue
    for (const [, attributes] of html.matchAll(/<a\b([^>]*)>/g)) {
      const href = unescaped(attributes.match(/ href="([^"]*)"/)?.[1] ?? '')
      if (/^[a-z][a-z+.-]*:/i.test(href)) continue
      const [file, id] = href.split('#')
      const target = file ? path.posix.join(path.posix.dirname(name), decodeURIComponent(file)) : name
      // Outside the book is the shelf, which is made later.
      if (href && (target.startsWith('../') || (pages.has(target) && (!id || !ids.has(target) || ids.get(target).has(decodeURIComponent(id)))))) continue
      if (!dead.has(href)) dead.set(href, name)
    }
  }
  return [...dead].map(([href, page]) => ({ page, href }))
}

const unescaped = (text) => text.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')

function chapterFooter(book, index) {
  const [previous, next] = [book.chapters[index - 1], book.chapters[index + 1]]
  const forward = next ? `<a class="go-on" data-finish href="${TOP}${next.slug}.html"><span class="button">Finish and continue</span><span class="next-title">Next: ${esc(next.title)}</span></a>` : `<a class="button" data-finish href="${TOP}index.html">Finish the book</a>`
  return `<footer class="chapter-end"><div>${forward}</div>${previous ? `<a class="previous" href="${TOP}${previous.slug}.html">Back to ${esc(previous.title)}</a>` : ''}</footer>`
}

// The names of the chapters are in the button, because a shelf knows nothing else about a book.
const markButton = (book) => `<button class="mark" data-mark="${esc(book.slug)}" data-title="${esc(book.title)}" data-slugs="${book.chapters.map((chapter) => chapter.slug).join(' ')}">${icon('check')}<span>Mark as read</span></button>`

const badge = (chapter) => ([...chapter.shown.values()].some((shown) => shown.isChanged) ? '<span class="badge changed">Code changed</span>' : '')

function homeHtml(book) {
  const parts = book.parts.map((part) => {
    const chapters = book.chapters.filter((chapter) => part.chapters.includes(chapter.slug))
    return `<section class="contents"><h2>${esc(part.title)}</h2><ul>${chapters.map((chapter) => `<li><a href="${TOP}${chapter.slug}.html" data-chapter="${chapter.slug}"><span class="number"><span>${book.chapters.indexOf(chapter) + 1}</span>${icon('check')}</span><span class="entry"><b>${esc(chapter.title)}<span class="badge new" hidden></span>${badge(chapter)}</b><span>${esc(chapter.summary)}</span></span><span class="read-mark">Read</span></a></li>`).join('')}</ul></section>`
  })
  const first = book.chapters[0]
  return `<header class="opening hero"><h1>${esc(book.title)}</h1><p class="summary">${esc(book.summary ?? '')}</p>
<div class="start"><a class="button" data-continue href="${TOP}${first ? first.slug : 'code'}.html">Start reading</a><span data-progress>${plural(book.chapters.length, 'chapter')}</span>${book.chapters.length ? markButton(book) : ''}</div>${questionCount(book) ? `<p class="before"><a href="${TOP}quiz.html">Test yourself</a> <span data-result>with ${plural(questionCount(book), 'question')} about the whole book</span></p>` : ''}<div class="meter"><i data-meter></i></div></header>${parts.join('')}
<p class="home-end"><a href="${TOP}print.html">Print the whole book</a></p>`
}

function ideasHtml(book) {
  const ideas = [...book.ideas].sort(([a], [b]) => a.localeCompare(b))
  const rows = ideas.map(([idea, chapter]) => {
    const later = book.chapters.filter((each) => each !== chapter && (each.needs.includes(idea) || each.needs.includes(chapter.slug)))
    return `<li><a href="${TOP}${chapter.slug}.html"><b>${esc(ideaName(idea))}</b></a><span>Explained in ${esc(chapter.title)}${later.length ? `. Used again in ${later.map((each) => `<a href="${TOP}${each.slug}.html">${esc(each.title)}</a>`).join(', ')}` : ''}</span></li>`
  })
  return `<header class="opening"><h1>Ideas</h1><p class="summary">Every idea this book teaches, and where.</p></header>${rows.length ? `<ul class="ideas">${rows.join('')}</ul>` : '<p class="empty">No chapter lists an idea under “teaches” yet.</p>'}`
}

function codeIndexHtml(book, explained) {
  const folders = new Map()
  for (const file of book.project.files.values()) if (!file.isSecret) folders.set(file.folder, [...(folders.get(file.folder) ?? []), file])
  const sections = [...folders].map(([folder, files]) => {
    const chapters = new Set(files.flatMap((file) => [file, ...file.symbols].flatMap((each) => explained.get(each) ?? [])))
    return `<section class="folder" id="${esc(folder)}"><h2>${esc(folder)}</h2>${chapters.size ? `<p>Explained in ${chapterLinks(chapters)}</p>` : ''}<ul>${files.map((file) => `<li><a href="${TOP}${codePage(file)}">${esc(path.basename(file.name))}</a></li>`).join('')}</ul></section>`
  })
  return `<header class="opening"><h1>The code</h1><p class="summary">${plural(book.project.files.size, 'file')} in ${plural(folders.size, 'folder')}. Choose a name inside a file to see what uses it.</p></header><label class="filter"><span>Show folders and files with</span><input type="search" data-filter autocomplete="off" spellcheck="false"></label>${sections.join('')}<p class="empty" data-none hidden>No file has that in its name.</p>`
}

const chapterLinks = (chapters) => [...chapters].map((chapter) => `<a href="${TOP}${chapter.slug}.html">${esc(chapter.title)}</a>`).join(', ')

async function fileHtml(file, explained) {
  const lines = await linesOf(file)
  const anchors = new Map()
  for (const symbol of file.symbols) if (!anchors.get(symbol.line)?.includes(symbol.id)) anchors.set(symbol.line, [...(anchors.get(symbol.line) ?? []), symbol.id])
  const chapters = new Set([file, ...file.symbols].flatMap((each) => explained.get(each) ?? []))
  const body = lines.map((line, index) => (anchors.get(index + 1) ?? []).map((id) => `<span class="anchor" id="${esc(id)}"></span>`).join('') + lineTag(line, index + 1, { id: true })).join('')
  return `<header class="opening file-opening"><p class="part"><a href="${TOP}code.html">The code</a> / <a href="${TOP}code.html#${esc(file.folder)}">${esc(file.folder)}</a></p><h1>${esc(path.basename(file.name))}</h1><p class="summary">A file from the project itself, not a chapter of the book.</p>${chapters.size ? `<p class="before">Explained in ${chapterLinks(chapters)}</p>` : ''}</header><figure class="pane whole-file"><figcaption><span>${plural(lines.length, 'line')}</span>${editorButton(file, 1)}</figcaption><pre tabindex="0" aria-label="${esc(file.name)}"><code>${body}</code></pre></figure>`
}

const coverHtml = (book) => `<span class="cover"><small>${book.mode === 'documentation' ? 'Documentation' : 'Learn'}</small><b>${esc(book.title)}</b></span>`

export function shelfHtml(books) {
  const cards = books.map((book) => {
    const errors = book.problems.filter((problem) => problem.level === 'error')
    if (errors.length) return `<li class="book broken" data-color="${colorOf(book)}"><div>${coverHtml(book)}<p>${icon('alert')}Not built: ${plural(errors.length, 'thing')} in it ${errors.length === 1 ? 'is' : 'are'} not true any more.</p>${problemList(errors)}</div></li>`
    const changed = book.chapters.filter((chapter) => [...chapter.shown.values()].some((shown) => shown.isChanged)).length
    return `<li class="book" data-color="${colorOf(book)}"><a href="${book.slug}/index.html">${coverHtml(book)}<div class="meter"><i></i></div><p>${esc(book.summary ?? '')}</p><p class="book-facts"><span data-book="${book.slug}" data-chapters="${book.chapters.length}">${plural(book.chapters.length, 'chapter')}</span>${changed ? `<span class="badge changed">${plural(changed, 'chapter')} to reread</span>` : ''}</p></a>${markButton(book)}</li>`
  })
  const list = books.length ? `<ul class="shelf">${cards.join('')}</ul>` : '<p class="empty">No books yet. In a project, ask your agent to use the skill <code>writing-codebook</code>, then run <code>codebook add</code> there.</p>'
  return simplePage('Codebook', `<header class="opening"><h1>Your books</h1><p class="summary">Each one explains a project with its own code.</p></header>${list}`)
}

const nameOf = ({ file, symbol }) => file && (symbol?.id ?? path.basename(file.name))

const problemList = (problems) => `<ul class="problems">${problems.map(({ where, text }) => `<li><b>${esc(where)}</b> ${esc(text)}</li>`).join('')}</ul>`

export const brokenHtml = (book) =>
  simplePage(book.title, `<header class="opening">${book.alone ? '' : `<p class="part"><a href="${TOP}index.html">All books</a></p>`}<h1>${esc(book.title)}</h1><p class="summary">This book is not shown, because part of it is not true any more. Correct these, then reload the page.</p></header>${problemList(book.problems.filter((problem) => problem.level === 'error'))}`, book.alone ? '' : '../')

const simplePage = (title, main, up = '') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link rel="icon" href="${up}assets/book.svg" type="image/svg+xml"><link rel="stylesheet" href="${up}assets/style.css?${version}"><script>${themeScript}</script></head><body class="single">${icons}<main id="main" class="home">${main}<p class="home-end"><button data-theme>${icon('sun')}${icon('moon')}<span>Light or dark</span></button></p></main><script src="${up}assets/grid.js?${version}"></script><script src="${up}assets/app.js?${version}" defer></script></body></html>`
    .replaceAll(`${TOP}../`, up)
    .replaceAll(TOP, up)
