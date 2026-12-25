// Reads the chapters of a book, puts the project's code into them and reports everything that is not true any more.
import fs from 'node:fs'
import path from 'node:path'
import MarkdownIt from 'markdown-it'
import { parse as parseYaml } from 'yaml'
import { inventoryOf, readManifests, sections } from './inventory.js'
import { digest, findPlaces, fingerprint, looksSecret, readProject } from './project.js'

const modes = ['learn', 'documentation']
const colors = ['iris', 'blue', 'teal', 'rose', 'amber']
const kinds = ['introduction', 'concept', 'feature', 'reference', 'decision']
const asideNames = { try: 'Try it', why: 'Why', careful: 'Careful', security: 'Security' }
const languageNames = { laravel: 'Laravel', php: 'PHP', go: 'Go', javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', vue: 'Vue', react: 'React', dart: 'Dart', flutter: 'Flutter', kotlin: 'Kotlin' }

// html: false, so markup in a chapter is shown as text and never runs.
export const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false })

// `folder` holds book.json. An error stops the book from being built, `changed` and `warning` do not.
export async function readBook(folder) {
  const problems = []
  const report = (level, where, text) => problems.push({ level, where, text })
  const book = { folder, slug: slugOf(folder), title: slugOf(folder), parts: [], chapters: [], problems, ideas: new Map() }

  try {
    Object.assign(book, JSON.parse(fs.readFileSync(path.join(folder, 'book.json'), 'utf8')))
    if (book.mode && !modes.includes(book.mode)) throw new Error(`the mode is "${book.mode}". Use ${modes.join(' or ')}`)
    if (book.color && !colors.includes(book.color)) throw new Error(`the color is "${book.color}". Use ${colors.join(', ')}`)
    if (!/^[a-z0-9-]+$/.test(book.slug)) throw new Error(`the slug "${book.slug}" may only hold small letters, digits and hyphens`)
    book.root = book.root ? path.resolve(folder, book.root) : rootOf(folder)
    const itself = path.relative(book.root, folder).split(path.sep).join('/')
    book.project = await readProject(book.root, book.source, [...(book.exclude ?? []), `${itself}/**`])
    book.manifests = readManifests(book.root, book.source ?? ['.'])
    book.inventory = inventoryOf(book.project, book.manifests)
  } catch (error) {
    report('error', 'book.json', error.message)
    return book
  }

  book.lock = readJson(path.join(folder, 'lock.json')) ?? {}
  book.images = path.join(folder, 'images')
  readChapters(book, report)
  for (const chapter of book.chapters) await fillChapter(book, chapter, (level, text) => report(level, chapter.slug, text))
  checkOrder(book, report)
  checkNotes(book, report)
  if (book.mode === 'documentation') checkDocumentation(book, report)
  for (const file of book.project.files.values()) {
    if (file.isSecret) report('warning', file.name, 'looks like it holds a secret, so the book does not show it')
  }

  return book
}

const isBookFolder = (folder) => /^\.?codebook$/.test(path.basename(folder))

// .codebook is always at the top of its project. Any other folder, such as docs/codebook, may be deeper.
export function rootOf(folder) {
  const parent = path.dirname(folder)
  if (path.basename(folder) === '.codebook') return parent
  for (let at = parent; at !== path.dirname(at); at = path.dirname(at)) {
    if (['composer.json', 'go.mod', 'package.json', '.git'].some((name) => fs.existsSync(path.join(at, name)))) return at
  }
  return parent
}

export const slugOf = (folder) => path.basename(isBookFolder(folder) ? rootOf(folder) : folder).toLowerCase().replace(/[^a-z0-9]+/g, '-')

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null)

function readChapters(book, report) {
  const folder = path.join(book.folder, 'chapters')
  const listed = new Set()
  for (const part of book.parts) {
    for (const slug of part.chapters) {
      if (listed.has(slug)) report('error', 'book.json', `lists the chapter "${slug}" twice`)
      listed.add(slug)
      const file = path.join(folder, `${slug}.md`)
      if (!/^[a-z0-9-]+$/.test(slug) || !fs.existsSync(file)) {
        report('error', 'book.json', `lists "${slug}", but chapters/${slug}.md does not exist`)
        continue
      }
      const source = fs.readFileSync(file, 'utf8')
      if (looksSecret(source)) report('error', slug, 'holds something that looks like a secret')
      try {
        const { data, body } = frontMatter(source)
        const chapter = { slug, part: part.title, kind: 'feature', needs: [], teaches: [], title: slug, summary: '', ...data, body, hash: digest(source), shown: new Map(), steps: [] }
        if (!data.title || !data.summary) report('error', slug, 'needs a title and a summary at the top')
        if (!kinds.includes(chapter.kind)) report('error', slug, `has the kind "${chapter.kind}". Use ${kinds.join(', ')}`)
        book.chapters.push(chapter)
      } catch (error) {
        report('error', slug, `the lines at the top cannot be read: ${error.message}`)
      }
    }
  }
  const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('.md')) : []
  for (const name of files) if (!listed.has(name.slice(0, -3))) report('warning', name, 'is not in book.json, so nobody will see it')
}

export function frontMatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  return match ? { data: parseYaml(match[1]) ?? {}, body: match[2] } : { data: {}, body: source }
}

async function fillChapter(book, chapter, report) {
  const tokens = markdown.parse(chapter.body, {})
  checkLinks(book, tokens, report)
  const asides = [...chapter.body.matchAll(/^>\s*\[!(\w+)\]/gm)].map((match) => match[1].toLowerCase())
  for (const name of new Set(asides)) {
    if (!asideNames[name] && !book.reader_knows?.includes(name)) report('error', `has an aside "${name}". Use ${Object.keys(asideNames).join(', ')}, or a name from reader_knows in book.json`)
  }

  const isQuestion = (token) => token.type === 'fence' && token.info.trim() === 'quiz'
  chapter.questions = tokens.filter(isQuestion).map((token) => readQuestion(book, chapter, token.content, report))
  for (const question of chapter.questions) if (chapter.questions.filter((each) => each.id === question.id).length > 1) report('error', `asks "${question.ask}" twice`)
  chapter.lists = tokens.filter((token) => token.type === 'fence' && token.info.trim() === 'list').map((token) => (token.meta = readList(book, token.content, report)))
  chapter.scenes = scenesOf(tokens.filter((token) => !isQuestion(token)))
  for (const scene of chapter.scenes) {
    const block = scene.block
    if (!block) continue
    if (block.unknown.length) report('error', `has a codebook block with "${block.unknown[0]}". Use show, focus, step or map`)
    if (block.show) scene.shown = show(book, chapter, block, report)
    scene.steps = block.steps.map((step) => {
      const [reference, note = ''] = step.split(/\s+\|\s+/)
      const target = find(book.project, reference)
      if (target.problem) report('error', `follows "${reference}": ${target.problem}`)
      else chapter.steps.push(target)
      return { ...target, reference, note }
    })
    if (block.map !== undefined && !packagesOf(book.project, block.map).nodes.length) report('error', `has a map of "${block.map}", which holds no code`)
  }

  if (chapter.finds) {
    try {
      chapter.places = await findPlaces(book.project, String(chapter.finds))
      if (!chapter.places.length) report('warning', `finds nothing for "${chapter.finds}"`)
    } catch (error) {
      report('error', `cannot search for "${chapter.finds}": ${error.message}`)
    }
  }
}

// A list of everything of one kind. The program finds the members, the chapter says what matters about them.
function readList(book, content, report) {
  const list = { kind: '', only: '', noted: [], rest: [] }
  const notes = new Map()
  for (const line of content.split('\n').filter((each) => each.trim())) {
    const [, name, value] = line.match(/^\s*(.+?):\s+(.*?)\s*$/) ?? [null, line.trim(), '']
    if (name === 'of') list.kind = value
    else if (name === 'only') list.only = value.replace(/\/$/, '')
    else notes.set(name, value)
  }
  if (!Object.hasOwn(sections, list.kind)) {
    report('error', `has a list of "${list.kind}". Use of: ${Object.keys(sections).join(', ')}`)
    return list
  }
  const place = (item) => item.file?.name ?? item.from
  const items = book.inventory[list.kind].filter((item) => !list.only || place(item).startsWith(`${list.only}/`))
  if (!items.length) report('error', `lists ${list.kind}${list.only ? ` in ${list.only}` : ''}, but there are none`)
  for (const [name, note] of notes) {
    const named = items.filter((item) => item.name === name)
    if (!named.length) report('error', `says something about "${name}", which is not one of the ${list.kind} any more`)
    list.noted.push(...named.map((item) => ({ ...item, note })))
  }
  list.rest = items.filter((item) => !notes.has(item.name))
  list.items = items
  const bare = list.rest.filter((item) => !item.about && !item.isPlain)
  if (bare.length && sections[list.kind].isVital) report('warning', `lists ${list.kind} without a word about ${someOf(bare)}`)
  return list
}

const someOf = (items) => `${items.slice(0, 8).map((item) => item.name).join(', ')}${items.length > 8 ? ` and ${items.length - 8} more` : ''}`

// Documentation is short, and leaves out nothing that runs by itself.
function checkDocumentation(book, report) {
  const listed = new Set(book.chapters.flatMap((chapter) => chapter.lists.flatMap((list) => list.items ?? [])))
  const shown = new Set(book.chapters.flatMap((chapter) => [...chapter.shown.values(), ...chapter.steps].map(({ symbol }) => symbol?.id.split('.')[0])))
  const text = book.chapters.map((chapter) => chapter.body).join('\n')
  for (const [kind, { isVital }] of Object.entries(sections)) {
    if (!isVital) continue
    const missing = book.inventory[kind].filter((item) => !listed.has(item) && !shown.has(item.symbol?.id) && !text.includes(`\`${item.name}\``))
    if (missing.length) report('warning', kind, `no chapter mentions ${someOf(missing)}`)
  }
  for (const chapter of book.chapters) {
    const words = chapter.body.replace(/```[\s\S]*?```/g, '').split(/\s+/).length
    if (chapter.shown.size > 3 || words > 700) report('warning', chapter.slug, `is long for documentation (${words} words, ${chapter.shown.size} pieces of code). Give the lay of the land and link to the rest`)
  }
}

// An answer that names code, "file#Name", must exist. So a question cannot outlive what it asks about.
function readQuestion(book, chapter, content, report) {
  const question = { ask: '', show: null, focus: [], answers: [], why: '' }
  for (const line of content.split('\n').filter((each) => each.trim())) {
    const [, name, value] = line.match(/^\s*(\w+):\s*(.*?)\s*$/) ?? [null, line.trim(), '']
    if (name === 'right' || name === 'wrong') question.answers.push({ isRight: name === 'right', text: value, order: digest(question.ask + value) })
    else if (name === 'focus') question.focus.push(value)
    else if (name === 'ask' || name === 'show' || name === 'why') question[name] = value
    else report('error', `has a question with "${name}". Use ask, show, focus, right, wrong or why`)
  }
  const name = `the question "${question.ask}"`
  const right = question.answers.filter((answer) => answer.isRight).length
  if (!question.ask || !question.why) report('error', `${name} needs an "ask" and a "why"`)
  if (right !== 1 || question.answers.length < 3) report('error', `${name} needs one right answer and at least two wrong ones`)
  if (new Set(question.answers.map((answer) => answer.text)).size !== question.answers.length) report('error', `${name} has the same answer twice`)
  for (const answer of question.answers) {
    if (!/^\S+\.\w+(#\S+)?$/.test(answer.text) || !answer.text.includes('/')) continue
    const target = find(book.project, answer.text)
    if (target.problem) report('error', `${name} has the answer "${answer.text}": ${target.problem}`)
    else Object.assign(answer, target)
  }
  // Mixed here and not in the browser, so nothing moves while the page loads. The order stays the same between builds.
  question.answers.sort((a, b) => a.order.localeCompare(b.order))
  checkLinks(book, markdown.parseInline(question.why, {}), report)
  if (question.show) question.shown = show(book, chapter, question, report)
  question.id = digest(`${chapter.slug}\0${question.ask}`)
  return question
}

function show(book, chapter, block, report) {
  const target = find(book.project, block.show)
  if (target.problem) {
    report('error', `shows "${block.show}": ${target.problem}`)
    return null
  }
  const { file, symbol } = target
  const lines = file.text.split('\n')
  if (!symbol && lines.at(-1) === '') lines.pop()
  const from = symbol?.start ?? 1
  const to = symbol?.end ?? lines.length
  const code = lines.slice(from - 1, to).join('\n')
  if (file.isSecret || looksSecret(code)) {
    report('error', `shows "${block.show}", but ${file.name} looks like it holds a secret`)
    return null
  }

  const focused = new Set()
  for (const text of block.focus) {
    const found = lines.slice(from - 1, to).flatMap((line, index) => (line.includes(text) ? [from + index] : []))
    if (!found.length) report('changed', `points at "${text}", which is no longer in ${block.show}`)
    found.forEach((line) => focused.add(line))
  }

  const hash = fingerprint(file, symbol)
  const known = book.lock[chapter.slug]?.[block.show]
  const isChanged = known !== undefined && known.hash !== hash
  if (isChanged && !chapter.shown.has(block.show)) report('changed', `${block.show} changed since this was written`)
  chapter.shown.set(block.show, { hash, code, file, symbol, isChanged })

  return { reference: block.show, file, symbol, from, to, focused, code, earlier: isChanged ? known.code : null }
}

// "folder/file.go#Type.Method", or a whole file.
export function find(project, reference) {
  const [name, id] = reference.split('#')
  const file = project.files.get(name)
  if (!file) {
    const sameName = [...project.files.keys()].filter((each) => path.basename(each) === path.basename(name))
    return { problem: `there is no such file in the project${sameName.length ? `. Did you mean ${sameName.slice(0, 3).join(' or ')}?` : ''}` }
  }
  if (id === undefined) return { file }
  const symbol = file.symbols.find((each) => each.id === id)
  if (symbol) return { file, symbol }
  const elsewhere = project.symbols.filter((each) => each.id === id).map((each) => `${each.file.name}#${id}`)
  const hint = elsewhere.length ? `It is now ${elsewhere.slice(0, 2).join(' or ')}` : `This file has ${file.symbols.map((each) => each.id).join(', ') || 'no symbols that Codebook can read'}`
  return { problem: `it is not in that file any more. ${hint}` }
}

// A scene is some text and the code beside it. It starts at a ## heading or at the next piece of code.
function scenesOf(tokens) {
  const scenes = []
  let scene = null
  const start = () => scenes.push((scene = { before: [], block: null, after: [] }))
  start()
  for (const token of tokens) {
    const isBlock = token.type === 'fence' && token.info.trim() === 'codebook'
    if ((token.type === 'heading_open' && token.level === 0 && token.tag === 'h2') || (isBlock && scene.block)) start()
    if (isBlock) scene.block = parseBlock(token.content)
    else (scene.block ? scene.after : scene.before).push(token)
  }
  return scenes.filter((each) => each.before.length || each.block)
}

// One "name: value" on each line. Not YAML, because code after "focus:" would need quoting.
function parseBlock(content) {
  const block = { show: null, focus: [], steps: [], map: undefined, unknown: [] }
  for (const line of content.split('\n').filter((each) => each.trim())) {
    const [, name, value] = line.match(/^\s*(\w+):\s*(.*?)\s*$/) ?? [null, line.trim(), '']
    if (name === 'show') block.show = value
    else if (name === 'focus') block.focus.push(value)
    else if (name === 'step') block.steps.push(value)
    else if (name === 'map') block.map = value
    else block.unknown.push(name)
  }
  return block
}

export const asideTitle = (name) => asideNames[name] ?? `If you know ${languageNames[name] ?? name}`

// A link may go to another chapter (the-queue.md), a file or symbol of the project, a picture of the book, or the web.
export function resolveLink(book, target) {
  if (/^(https?:|mailto:|#)/.test(target)) return { kind: 'web' }
  const [name] = target.split('#')
  if (name.endsWith('.md') && !name.includes('/')) {
    const slug = name.slice(0, -3)
    return book.chapters.some((chapter) => chapter.slug === slug) ? { kind: 'chapter', slug } : { problem: `there is no chapter ${name}` }
  }
  const found = find(book.project, decodeURIComponent(target))
  return found.problem ? found : { kind: 'code', ...found }
}

function checkLinks(book, tokens, report) {
  for (const token of tokens.flatMap((each) => each.children ?? [])) {
    if (token.type === 'image') {
      const source = token.attrGet('src')
      if (!/^(\.\.\/)?images\/[\w.-]+$/.test(source) || !fs.existsSync(path.join(book.images, path.basename(source)))) report('error', `has the picture "${source}". Put it in images/ and write ../images/name.png`)
      else if (!token.content) report('warning', `has the picture "${source}" without a description`)
    }
    if (token.type === 'link_open') {
      const link = resolveLink(book, token.attrGet('href'))
      if (link.problem) report('error', `links to "${token.attrGet('href')}": ${link.problem}`)
    }
  }
}

// An idea is taught by the chapter that lists it, or by the chapter of that name.
function checkOrder(book, report) {
  const place = new Map(book.chapters.map((chapter, index) => [chapter.slug, index]))
  for (const chapter of book.chapters) {
    for (const idea of chapter.teaches) {
      if (book.ideas.has(idea)) report('warning', chapter.slug, `teaches "${idea}", and so does ${book.ideas.get(idea).slug}`)
      else book.ideas.set(idea, chapter)
    }
  }
  const teacher = (need) => book.chapters[place.get(need)] ?? book.ideas.get(need)

  for (const chapter of book.chapters) {
    chapter.before = [...new Set(chapter.needs.map(teacher))].filter((each) => each && each !== chapter)
    for (const need of chapter.needs) if (!teacher(need)) report('error', chapter.slug, `needs "${need}", which no chapter teaches`)
  }
  const finished = new Set()
  const visit = (chapter, trail) => {
    if (trail.includes(chapter)) {
      report('error', chapter.slug, `needs itself: ${[...trail.slice(trail.indexOf(chapter)), chapter].map((each) => each.slug).join(', then ')}`)
      return
    }
    if (finished.has(chapter)) return
    chapter.before.forEach((each) => visit(each, [...trail, chapter]))
    finished.add(chapter)
  }
  book.chapters.forEach((chapter) => visit(chapter, []))
  for (const chapter of book.chapters) {
    for (const each of chapter.before) if (place.get(each.slug) > place.get(chapter.slug)) report('warning', chapter.slug, `needs ${each.slug}, which comes later in the book`)
  }
}

// Notes are what an agent wrote down while it built something. They wait here until they are a chapter.
function checkNotes(book, report) {
  const folder = path.join(book.folder, 'notes')
  for (const name of fs.existsSync(folder) ? fs.readdirSync(folder).filter((each) => each.endsWith('.md')) : []) {
    const where = `notes/${name}`
    try {
      const { data } = frontMatter(fs.readFileSync(path.join(folder, name), 'utf8'))
      if (!data.title) report('warning', where, 'has no title at the top')
      if (!data.chapter) report('note', where, 'waits to become a chapter')
      if (data.chapter && !book.chapters.some((chapter) => chapter.slug === data.chapter)) report('warning', where, `names the chapter "${data.chapter}", which does not exist`)
      if (data.chapter) continue
      for (const reference of data.code ?? []) {
        const { problem } = find(book.project, reference)
        if (problem) report('warning', where, `names "${reference}": ${problem}`)
      }
    } catch (error) {
      report('warning', where, `the lines at the top cannot be read: ${error.message}`)
    }
  }
}

// Remembers the code that each chapter was written about. Only `confirm` replaces what is already there.
export function saveLock(book, confirmed = []) {
  const lock = {}
  for (const chapter of [...book.chapters].sort((a, b) => a.slug.localeCompare(b.slug))) {
    for (const [reference, { hash, code }] of [...chapter.shown].sort(([a], [b]) => a.localeCompare(b))) {
      const known = book.lock[chapter.slug]?.[reference]
      ;(lock[chapter.slug] ??= {})[reference] = known && !confirmed.includes(chapter.slug) ? known : { hash, code }
    }
  }
  const file = path.join(book.folder, 'lock.json')
  const text = `${JSON.stringify(lock, null, 2)}\n`
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return
  fs.writeFileSync(`${file}.new`, text)
  fs.renameSync(`${file}.new`, file)
}

const largestMap = 16

// Folders that hold code, and which of them uses which. When there are too many to read, only the top ones, with all that is in them.
export function packagesOf(project, within = '') {
  const isInside = (file) => file.language && !file.isTest && (!within || file.folder === within || file.folder.startsWith(`${within}/`))
  const files = [...project.files.values()].filter(isInside)
  const topOf = ({ folder }) => (folder === within ? folder : path.posix.join(within, path.posix.relative(within || '.', folder).split('/')[0]))
  const groupOf = new Set(files.map((file) => file.folder)).size > largestMap ? topOf : (file) => file.folder

  const nodes = new Map()
  for (const file of files) {
    const folder = groupOf(file)
    if (!nodes.has(folder)) nodes.set(folder, { folder, files: 0, uses: new Set() })
    nodes.get(folder).files++
  }
  for (const symbol of files.flatMap((file) => file.symbols)) {
    for (const [target, isCertain] of symbol.uses) {
      if (isCertain && isInside(target.file) && groupOf(target.file) !== groupOf(symbol.file)) nodes.get(groupOf(symbol.file)).uses.add(groupOf(target.file))
    }
  }
  return { nodes: [...nodes.values()] }
}

export function gaps(book, count = 15) {
  const shown = new Set(book.chapters.flatMap((chapter) => [...chapter.shown.values()].flatMap(({ file, symbol }) => (symbol ? [symbol] : file.symbols))))
  for (const symbol of [...shown]) if (symbol.fields) symbol.file.symbols.filter((each) => each.id.startsWith(`${symbol.id}.`) && each.node.startIndex >= symbol.node.startIndex && each.node.endIndex <= symbol.node.endIndex).forEach((each) => shown.add(each))
  const users = new Map()
  for (const symbol of book.project.symbols) if (!symbol.file.isTest) for (const target of symbol.uses.keys()) users.set(target, (users.get(target) ?? 0) + 1)
  return book.project.symbols
    .filter((symbol) => !symbol.file.isTest && !shown.has(symbol) && symbol.body && !symbol.fields?.size)
    .map((symbol) => ({ symbol, lines: symbol.end - symbol.start + 1, users: users.get(symbol) ?? 0 }))
    .sort((a, b) => b.lines + b.users * 5 - a.lines - a.users * 5)
    .slice(0, count)
}
