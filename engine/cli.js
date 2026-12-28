#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gaps, readBook, saveLock, slugOf } from './book.js'
import { inventoryOf, readManifests, sections } from './inventory.js'
import { readProject } from './project.js'

const tool = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const shelf = path.join(tool, 'books')
const usage = `codebook: turn a codebase into a book

  codebook serve [port]             read your books at http://localhost:4700
  codebook build [book]             write the website into dist/, or [book] alone
  codebook check [book]             list what is not true any more. Ends with an error when there is something
  codebook confirm [book] <chapter> say that you read a chapter again and it is right
  codebook gaps [book]              suggest code that no chapter shows
  codebook facts [project] [kind]   list its commands, jobs, observers, packages and so on, or one kind. Needs no book
  codebook add [project]            put a project's .codebook on your shelf
  codebook site <book> <folder>     write one book as a website of its own
  codebook skills [--force]         copy the skills to ~/.claude/skills, so that Claude Code has them in every project

[book] is a name on the shelf or a folder. Without it: the .codebook here, or else every book on the shelf.`

const [command, ...rest] = process.argv.slice(2)
const commands = { serve, build, check, confirm, gaps: listGaps, facts, add, site, skills }
try {
  if (command && !Object.hasOwn(commands, command) && !/^(help|--help|-h)$/.test(command)) throw new Error(`there is no command "${command}"\n\n${usage}`)
  if (Object.hasOwn(commands, command ?? '')) await commands[command](...rest)
  else console.log(usage)
} catch (error) {
  console.error(`codebook: ${error.message}`)
  process.exitCode = 1
}

function booksOnShelf() {
  return !fs.existsSync(shelf) ? [] : fs.readdirSync(shelf).map((name) => path.join(shelf, name)).filter((folder) => fs.existsSync(path.join(folder, 'book.json'))).map((folder) => fs.realpathSync(folder))
}

function chosen(name) {
  if (name) {
    const found = [path.join(shelf, name), path.resolve(name), path.resolve(name, '.codebook')].find((folder) => fs.existsSync(path.join(folder, 'book.json')))
    if (!found) throw new Error(`there is no book "${name}"`)
    return [fs.realpathSync(found)]
  }
  return fs.existsSync('.codebook/book.json') ? [path.resolve('.codebook')] : booksOnShelf()
}

async function build(name) {
  const { buildBooks } = await import('./build.js')
  const books = await buildBooks(chosen(name), booksOnShelf(), path.join(tool, 'dist'))
  books.forEach(print)
  if (books.some((book) => book.problems.some((problem) => problem.level === 'error'))) process.exitCode = 1
  else console.log(`\nOpen ${path.join(tool, 'dist/index.html')}`)
}

async function serve(port = '4700') {
  const { startServer } = await import('./serve.js')
  await startServer({ port: Number(port), folders: booksOnShelf, output: path.join(tool, 'dist'), onProblems: print })
}

async function site(name, output) {
  if (!output) throw new Error('name the book and the folder to write')
  const { buildAlone, isBroken } = await import('./build.js')
  const book = await buildAlone(chosen(name)[0], path.resolve(output))
  print(book)
  if (isBroken(book)) process.exitCode = 1
}

async function facts(project = '.', only) {
  if (only && !Object.hasOwn(sections, only)) throw new Error(`there is no kind "${only}". Use ${Object.keys(sections).join(', ')}`)
  const root = path.resolve(project)
  const found = inventoryOf(await readProject(root), readManifests(root, ['.', ...fs.readdirSync(root, { withFileTypes: true }).filter((each) => each.isDirectory()).map((each) => each.name)]))
  for (const [kind, items] of Object.entries(found)) {
    if (only && kind !== only) continue
    if (items.length) console.log(`\n${kind} (${items.length})`)
    for (const { name, fact, about, file, symbol, from } of items) console.log(`  ${name}${fact ? ` [${fact}]` : ''}  ${file ? `${file.name}${symbol ? `#${symbol.id}` : ''}` : from}${about ? `  "${about}"` : ''}`)
  }
}

async function check(name) {
  for (const folder of chosen(name)) {
    const book = await readBook(folder)
    if (!book.problems.some((problem) => problem.level === 'error')) {
      const { deadLinks, renderBook } = await import('./render.js')
      for (const { page, href } of deadLinks(await renderBook(book))) book.problems.push({ level: 'error', where: page.replace(/\.html$/, ''), text: href ? `has a link to "${href}", which does not exist` : 'has a link without an address' })
    }
    if (!fs.existsSync(path.join(folder, 'lock.json'))) book.problems.push({ level: 'warning', where: 'lock.json', text: 'is missing, so nobody will notice when the code changes. Run "codebook build" and commit it' })
    print(book)
    if (book.problems.some((problem) => problem.level === 'error' || problem.level === 'changed')) process.exitCode = 1
  }
}

async function confirm(...names) {
  const slug = names.pop()
  if (!slug) throw new Error('name the chapter, such as: codebook confirm the-queue')
  const books = (await Promise.all(chosen(names[0]).map(readBook))).filter((book) => book.chapters.some((chapter) => chapter.slug === slug))
  if (books.length !== 1) throw new Error(books.length ? `more than one book has a chapter "${slug}". Name the book first` : `there is no chapter "${slug}"`)
  const [book] = books
  if (book.problems.some((problem) => problem.level === 'error')) {
    print(book)
    throw new Error('correct the errors first')
  }
  saveLock(book, [slug])
  console.log(`Confirmed ${slug}: it describes the code as it is now.`)
}

async function listGaps(name) {
  for (const folder of chosen(name)) {
    const book = await readBook(folder)
    console.log(`\n${book.title}: code that no chapter shows. Suggestions, not a target.\n`)
    for (const { symbol, lines, users } of gaps(book)) console.log(`${String(lines).padStart(5)} lines ${String(users).padStart(3)} users  ${symbol.file.name}#${symbol.id}`)
  }
}

// Never over something that differs without being told to: it may hold the owner's own changes.
function skills(option) {
  const target = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude'), 'skills')
  const source = path.join(tool, 'skills')
  for (const name of fs.readdirSync(source)) {
    const [from, to] = [path.join(source, name), path.join(target, name)]
    const old = fs.lstatSync(to, { throwIfNoEntry: false })
    if (old && fs.existsSync(to) && fs.realpathSync(to) === fs.realpathSync(from)) console.log(`${name}: linked to this folder already`)
    else if (old && isSame(from, to)) console.log(`${name}: up to date`)
    else if (old && option !== '--force') {
      console.log(`${name}: ${to} is different. Replace it with: codebook skills --force`)
      process.exitCode = 1
    } else {
      fs.rmSync(to, { recursive: true, force: true })
      fs.cpSync(from, to, { recursive: true })
      console.log(`${name}: copied to ${to}`)
    }
  }
}

function isSame(from, to) {
  const read = (folder) => (fs.existsSync(folder) && fs.statSync(folder).isDirectory() ? fs.readdirSync(folder, { recursive: true }).sort().map((name) => [name, fs.statSync(path.join(folder, name)).isFile() ? fs.readFileSync(path.join(folder, name), 'utf8') : '']) : null)
  return JSON.stringify(read(from)) === JSON.stringify(read(to))
}

function add(project = '.') {
  const folder = [path.resolve(project, '.codebook'), path.resolve(project)].find((each) => fs.existsSync(path.join(each, 'book.json')))
  if (!folder) throw new Error(`${path.resolve(project)} has no .codebook/book.json yet. Ask your agent to use the skill writing-codebook`)
  const { slug = slugOf(folder) } = JSON.parse(fs.readFileSync(path.join(folder, 'book.json'), 'utf8'))
  const link = path.join(shelf, path.basename(slug))
  if (fs.lstatSync(link, { throwIfNoEntry: false })) {
    if (fs.existsSync(link) && fs.realpathSync(link) === fs.realpathSync(folder)) return console.log('It is on the shelf already.')
    throw new Error(`the shelf already has another book called "${path.basename(link)}"`)
  }
  fs.mkdirSync(shelf, { recursive: true })
  fs.symlinkSync(folder, link)
  console.log(`Added ${path.basename(link)}. Read it with: codebook serve`)
}

function print(book) {
  const signs = { error: 'wrong  ', changed: 'reread ', warning: 'look at', note: 'note   ' }
  const order = Object.keys(signs)
  console.log(`\n${book.title}: ${book.problems.length ? '' : 'everything in it is still true'}`)
  for (const { level, where, text } of [...book.problems].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))) console.log(`  ${signs[level]}  ${where}: ${text}`)
}
