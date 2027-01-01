import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, utimesSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { buildAlone, buildBooks, isBroken } from '../../engine/build.js'
import { startServer } from '../../engine/serve.js'
import { sample } from './support.js'

const read = (...parts) => readFileSync(path.join(...parts), 'utf8')
const spoil = (project) => project.change('store/store.go', ') Save(', ') Keep(')

test('one book becomes a website of its own, with a stamp of the files it came from', async () => {
  const project = sample()
  const output = path.join(project.root, 'out')
  assert.equal(isBroken(await buildAlone(path.join(project.root, '.codebook'), output)), false)
  assert.match(read(output, 'saving.html'), /How it is saved/)
  assert.doesNotMatch(read(output, 'index.html'), /<html[^>]*data-color/)
  assert.ok(existsSync(path.join(output, 'assets/app.js')))
  const stamp = JSON.parse(read(output, 'stamp.json'))
  assert.ok(stamp['../store/store.go'] && stamp['chapters/saving.md'] && stamp['../store'])
  assert.equal('lock.json' in stamp, false)
})

test('a broken book keeps its earlier pages, and says what is wrong beside them', async () => {
  const project = sample()
  const [folder, output] = [path.join(project.root, '.codebook'), path.join(project.root, 'out')]
  await buildAlone(folder, output)
  const [page, stamp] = [read(output, 'saving.html'), read(output, 'stamp.json')]
  spoil(project)
  assert.equal(isBroken(await buildAlone(folder, output)), true)
  assert.equal(read(output, 'saving.html'), page)
  assert.match(read(output, 'broken.html'), /Store\.Save/)
  assert.notEqual(read(output, 'stamp.json'), stamp)
})

test('a book that cannot keep its lock is still built', { skip: process.getuid?.() === 0 }, async (t) => {
  const project = sample()
  const folder = path.join(project.root, '.codebook')
  const errors = t.mock.method(console, 'error', () => {})
  chmodSync(folder, 0o555)
  t.after(() => chmodSync(folder, 0o755))
  await buildAlone(folder, path.join(project.root, 'out'))
  assert.ok(existsSync(path.join(project.root, 'out/saving.html')))
  assert.match(errors.mock.calls[0].arguments[0], /lock\.json cannot be written here/)
})

test('a broken book on the shelf does not stop the others', async () => {
  const [good, bad] = [sample(), sample()]
  bad.change('.codebook/book.json', '"Sample"', '"Broken one"')
  spoil(bad)
  const folders = [good, bad].map(({ root }) => path.join(root, '.codebook'))
  const output = path.join(good.root, 'out')
  const [first, second] = await buildBooks(folders, folders, output)
  assert.ok(existsSync(path.join(output, first.slug, 'saving.html')))
  assert.equal(existsSync(path.join(output, second.slug)), false)
  assert.match(read(output, 'index.html'), /Broken one/)
})

async function serving(t, project) {
  t.mock.method(console, 'log', () => {})
  const server = await startServer({ port: 0, folders: () => [path.join(project.root, '.codebook')], output: path.join(project.root, 'out') })
  t.after(() => server.close())
  const { slug } = await project.read()
  const ask = (url, method = 'GET', headers = {}) =>
    new Promise((resolve, reject) => {
      http.request({ host: '127.0.0.1', port: server.address().port, path: url, method, headers, agent: false }, async (response) => resolve({ status: response.statusCode, type: response.headers['content-type'], body: (await response.toArray()).join('') })).on('error', reject).end()
    })
  return { slug, ask, open: (file, line = 3) => ask(`/open?book=${slug}&file=${file}&line=${line}`, 'POST', { 'sec-fetch-site': 'same-origin' }) }
}

test('the server gives each file its own type, and only reads', async (t) => {
  const { slug, ask } = await serving(t, sample())
  assert.equal((await ask(`/${slug}/`)).type, 'text/html; charset=utf-8')
  assert.equal((await ask('/assets/app.js')).type, 'text/javascript')
  assert.equal((await ask('/nothing.html')).status, 404)
  assert.equal((await ask('/', 'DELETE')).status, 405)
})

test('an address that cannot be read is an error on the page, and the server goes on', async (t) => {
  const errors = t.mock.method(console, 'error', () => {})
  const { ask } = await serving(t, sample())
  assert.equal((await ask('/%E0%A4%A')).status, 500)
  assert.equal(errors.mock.callCount(), 1)
  assert.equal((await ask('/')).status, 200)
})

for (const [editor, expected] of Object.entries({ code: (file) => `-g ${file}:3`, phpstorm: (file) => `--line 3 ${file}` })) {
  test(`a line opens in ${editor}, and only in a file of the book`, async (t) => {
    const project = sample()
    const [program, seen] = [path.join(project.root, 'bin', editor), path.join(project.root, 'seen')]
    mkdirSync(path.dirname(program))
    project.write(`bin/${editor}`, `#!/bin/sh\necho "$@" > '${seen}.part' && mv '${seen}.part' '${seen}'\n`)
    chmodSync(program, 0o755)
    process.env.CODEBOOK_EDITOR = program
    t.after(() => delete process.env.CODEBOOK_EDITOR)
    const { open } = await serving(t, project)

    assert.equal((await open('../../etc/passwd')).status, 403)
    assert.equal((await open('store/store.go', 'x')).status, 403)
    assert.equal(existsSync(seen), false)
    assert.equal((await open('store/store.go')).status, 204)
    for (let tries = 0; tries < 200 && !existsSync(seen); tries++) await setTimeout(10)
    assert.equal(read(seen).trim(), expected(path.join(project.root, 'store/store.go')))
  })
}

const run = (program, args, options = {}) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', program, ...args], { encoding: 'utf8', ...options })
  return { status, stdout, stderr }
}
const cli = path.resolve('engine/cli.js')

test('the command explains itself, and refuses a command that does not exist', () => {
  assert.match(run(cli, ['help']).stdout, /codebook check \[book\]/)
  const wrong = run(cli, ['toString'])
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /there is no command "toString"/)
  assert.match(run(cli, ['check', '/nowhere']).stderr, /there is no book "\/nowhere"/)
})

test('the command checks, writes and confirms the book of the folder it runs in', () => {
  const project = sample()
  const here = (...args) => run(cli, args, { cwd: project.root })
  assert.equal(here('site', '.').status, 1)
  assert.equal(here('site', '.', 'out').status, 0)
  assert.match(here('check').stdout, /everything in it is still true/)

  project.change('store/store.go', '0o600', '0o644')
  const changed = here('check')
  assert.equal(changed.status, 1)
  assert.match(changed.stdout, /reread +saving/)
  assert.match(here('confirm', 'nothing').stderr, /there is no chapter "nothing"/)
  assert.match(here('confirm').stderr, /name the chapter/)
  assert.equal(here('confirm', 'saving').status, 0)
  assert.equal(here('check').status, 0)

  spoil(project)
  assert.match(here('confirm', 'saving').stderr, /correct the errors first/)
  assert.equal(here('site', '.', 'out').status, 1)
})

test('the command lists what no chapter shows, and the facts of a project without a book', () => {
  const { root } = sample()
  assert.match(run(cli, ['gaps'], { cwd: root }).stdout, /cmd\/app\/main\.go#app\.run/)
  assert.match(run(cli, ['facts', 'tests/shop']).stdout, /commands \(\d+\)[\s\S]*CloseDay\.php/)
  assert.match(run(cli, ['facts', 'tests/shop', 'jobs']).stdout, /^\njobs \(\d+\)\n( {2}.+\n)+$/)
  assert.match(run(cli, ['facts', 'tests/shop', 'job']).stderr, /there is no kind "job"\. Use commands/)
})

test('a dead link in a chapter ends the check with an error', () => {
  const project = sample()
  project.change('.codebook/chapters/saving.md', 'First.', 'See [below](#nowhere).')
  const { status, stdout } = run(cli, ['check'], { cwd: project.root })
  assert.equal(status, 1)
  assert.match(stdout, /has a link to "[^"]*#nowhere", which does not exist/)
})

function ownTool() {
  const tool = path.join(sample().root, 'tool')
  for (const part of ['build', 'assets', 'skills']) cpSync(part, path.join(tool, part), { recursive: true })
  return tool
}

test('the server starts again by itself when the program was updated', async (t) => {
  const tool = ownTool()
  const program = path.join(tool, 'build/codebook.mjs')
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', program, 'serve', '0'], { detached: true, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => process.kill(-child.pid))
  let output = ''
  child.stdout.on('data', (text) => (output += text))
  const address = async (nth) => {
    for (let tries = 0; tries < 1000; tries++, await setTimeout(10)) {
      const found = [...output.matchAll(/Reading at (http:\S+)/g)][nth]
      if (found) return found[1]
    }
    throw new Error(`the server did not start: ${output}`)
  }
  const first = await address(0)
  utimesSync(program, new Date(), new Date(Date.now() + 5000))
  const page = await fetch(first)
  assert.equal(page.headers.get('refresh'), '1')
  assert.match(await page.text(), /was updated and starts again/)
  assert.equal((await fetch(await address(1))).status, 200)
})

test('a book goes on the shelf once, and is built from there', () => {
  const tool = ownTool()
  const project = sample()
  const other = sample()
  project.change('.codebook/book.json', '"title"', '"slug": "shelf", "title"')
  other.change('.codebook/book.json', '"title"', '"slug": "shelf", "title"')
  const program = path.join(tool, 'build/codebook.mjs')
  const elsewhere = { cwd: tool }

  assert.match(run(program, ['add', '/nowhere'], elsewhere).stderr, /has no \.codebook\/book\.json yet/)
  assert.match(run(program, ['add', project.root], elsewhere).stdout, /Added shelf/)
  assert.equal(realpathSync(path.join(tool, 'books/shelf')), realpathSync(path.join(project.root, '.codebook')))
  assert.match(run(program, ['add', project.root], elsewhere).stdout, /on the shelf already/)
  assert.match(run(program, ['add', other.root], elsewhere).stderr, /already has another book called "shelf"/)
  assert.equal(run(program, ['build'], elsewhere).status, 0)
  assert.match(read(tool, 'dist/shelf/saving.html'), /How it is saved/)
})
