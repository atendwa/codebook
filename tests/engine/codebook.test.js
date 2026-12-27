// The promises of the book, each tried on a copy of the small project in test/sample.
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { gaps, packagesOf, readBook, saveLock } from '../../engine/book.js'
import { inventoryOf, readManifests } from '../../engine/inventory.js'
import { fingerprint, looksSecret, readProject } from '../../engine/project.js'
import { deadLinks, difference, renderBook } from '../../engine/render.js'
import { startServer } from '../../engine/serve.js'
import { copies, found, sample } from './support.js'

const usesOf = (book, id) => Object.fromEntries([...book.project.symbols.find((symbol) => symbol.id === id).uses].map(([target, isCertain]) => [target.id, isCertain]))

test('a book that is right has no problems', async () => {
  assert.deepEqual((await sample().read()).problems, [])
})

test('moving code, comments and layout change nothing', async () => {
  const project = sample()
  saveLock(await project.read())
  project.change('store/store.go', '// Save writes once.\nfunc (s *Store) Save(body []byte) error {\n\treturn os.WriteFile(s.Path, body, limit(0o600))', 'var other = 1\n\n// Something else.\nfunc (s *Store) Save( body []byte ) error {\n\n\t// why\n\treturn os.WriteFile(\n\t\ts.Path, body, limit(0o600),\n\t)')
  const book = await project.read()
  assert.deepEqual(book.problems, [])
  assert.equal(book.chapters[0].scenes[0].shown.from, 11)
})

test('changed code marks only the chapters that show it, until someone confirms', async () => {
  const project = sample()
  saveLock(await project.read())
  project.change('store/store.go', '0o600', '0o644')
  const changed = await project.read()
  assert.deepEqual(found(changed, 'changed'), ['saving: store/store.go#Store.Save changed since this was written'])
  assert.match((await renderBook(changed)).get('saving.html'), /The code changed since this was written.*class="removed">- .*0o600.*class="added">\+ .*0o644/s)
  assert.doesNotMatch((await renderBook(changed)).get('checking.html'), /class="notice"/)

  saveLock(changed)
  assert.equal(found(await project.read(), 'changed').length, 1, 'building must not confirm')
  saveLock(changed, ['saving'])
  assert.deepEqual((await project.read()).problems, [])
})

test('a change inside a text is a change, also when it is only a space', async () => {
  const project = sample()
  saveLock(await project.read())
  project.change('web/Actions/Keep.php', 'self::twice($value)', "self::twice(' ')")
  saveLock(await project.read(), ['checking'])
  project.change('web/Actions/Keep.php', "' '", "'  '")
  assert.equal(found(await project.read(), 'changed').length, 1)
})

test('a name that is gone is an error that names the chapter', async () => {
  const project = sample()
  project.change('store/store.go', ') Save(', ') Keep(')
  assert.match(found(await project.read(), 'error').at(-1), /^saving: shows "store\/store\.go#Store\.Save".*This file has .*Store\.Keep/)
})

test('marked text that is gone is reported', async () => {
  const project = sample()
  project.change('.codebook/chapters/saving.md', 'focus: os.WriteFile', 'focus: os.Create')
  assert.match(found(await project.read(), 'changed')[0], /points at "os\.Create"/)
})

test('certain uses and guesses are kept apart', async () => {
  const book = await sample().read()
  assert.equal(usesOf(book, 'app.run')['Store.Save'], true)
  assert.deepEqual(usesOf(book, 'Store.Save'), { Store: true, limit: true })
  assert.equal('Store' in usesOf(book, 'main'), false, 'a variable that hides a package is not the package')
  assert.deepEqual(usesOf(book, 'Keep.handle'), { 'Check.isValid': true, 'Keep.twice': true })

  const project = sample()
  project.change('cmd/app/main.go', '\ta.disk.Save(nil)\n', '')
  assert.equal(usesOf(await project.read(), 'app.run')['Store.Save'], false, 'a call through an interface is a guess')
})

test('a circle of chapters and an idea nobody teaches are errors', async () => {
  const project = sample()
  project.change('.codebook/chapters/saving.md', 'teaches:', 'needs: [checking]\nteaches:')
  assert.match(found(await project.read(), 'error')[0], /needs itself: saving, then checking, then saving/)
  project.change('.codebook/chapters/saving.md', '[checking]', '[magic]')
  assert.match(found(await project.read(), 'error')[0], /needs "magic", which no chapter teaches/)
})

test('a question needs one right answer, a reason, and code that exists', async () => {
  const project = sample()
  const pages = await renderBook(await project.read())
  assert.equal(pages.get('quiz.html').match(/data-right/g).length, 1)
  assert.ok(pages.get('saving.html').includes('&lt;b&gt;knows'))
  assert.doesNotMatch(pages.get('data.js'), /Which method saves/, 'search must not give answers away')

  project.change('.codebook/chapters/saving.md', 'wrong: store/store.go#limit', 'right: store/store.go#limits')
  const errors = found(await project.read(), 'error')
  assert.match(errors[0], /needs one right answer/)
  assert.match(errors[1], /has the answer "store\/store\.go#limits": it is not in that file/)
})

test('markup in a chapter is shown and never runs', async () => {
  const page = (await renderBook(await sample().read())).get('saving.html')
  assert.ok(page.includes('&lt;img src=x'))
  assert.doesNotMatch(page, /<img src=x|<script>alert/)
})

test('secrets, settings files and ignored files stay out', async () => {
  const project = sample()
  const key = `-----BEGIN PRIVATE KEY-----\\n${'MIIEvQIBADANBgkqhkiG9w0B'.repeat(4)}`
  project.write('.env', 'A=1')
  project.change('store/store.go', '0o600', `0o600 /* ${key} */`)
  const book = await project.read()
  assert.equal(book.project.files.has('.env'), false)
  assert.match(found(book, 'error')[0], /store\/store\.go looks like it holds a secret/)
  assert.equal(looksSecret('$password = "correct4horse5battery"'), true)
  assert.equal(looksSecret("'token' => 'validation.required'"), false)
  assert.equal(looksSecret("$pin ? 'api/v1/auth/pin-token' : 'api/v1/auth/token'"), false)
  assert.equal(looksSecret('$token = "aB3dE/fG7hI9jK/lM2nO4pQ"'), true)
})

test('without git the same files are left out', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-ignore-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const put = (name, text = 'x') => {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    writeFileSync(path.join(root, name), text)
  }
  put('.gitignore', '# notes\n*.log\n!keep.log\n/top.txt\ncerts/\ndeep/**/gone.txt\npublic/build\ndata-[ab].txt\n\\#odd.txt\n')
  put('app/cache/.gitignore', '*\n!.gitignore\n!shown.txt\n')
  for (const name of ['a.log', 'app/b.log', 'app/keep.log', 'top.txt', 'app/top.txt', 'certs/ca.txt', 'app/certs/x.txt', 'app/x/certs', 'deep/gone.txt', 'deep/a/b/gone.txt', 'deep/a/stay.txt', 'public/build/x.js', 'app/public/build/x.js', 'data-a.txt', 'data-c.txt', '#odd.txt', 'app/cache/hidden.txt', 'app/cache/shown.txt', '.hidden/c.log', '.hidden/d.txt']) put(name)
  execFileSync('git', ['init', '-q'], { cwd: root })
  const names = async (sources) => [...(await readProject(root, sources)).files.keys()]
  const [all, app] = [await names(['.']), await names(['app'])]
  const before = process.env.PATH
  process.env.PATH = '/nowhere'
  t.after(() => (process.env.PATH = before))
  assert.throws(() => execFileSync('git', ['--version'], { stdio: 'ignore' }))
  assert.ok(all.includes('app/keep.log') && !all.includes('a.log') && !all.includes('certs/ca.txt'))
  assert.deepEqual(await names(['.']), all)
  assert.deepEqual(await names(['app']), app)
})

test('a link that leads back to the project is not followed', async () => {
  const project = sample()
  symlinkSync(project.root, path.join(project.root, 'web/loop'))
  const book = await project.read()
  assert.deepEqual(book.problems, [])
  assert.equal([...book.project.files.keys()].some((name) => name.includes('loop')), false)
})

test('a source outside the project is refused', async () => {
  const project = sample()
  project.change('.codebook/book.json', '["."]', '["../.."]')
  assert.match(found(await project.read(), 'error')[0], /outside the project/)
})

test('a note waits until it is a chapter', async () => {
  const project = sample()
  const { mkdirSync } = await import('node:fs')
  mkdirSync(path.join(project.root, '.codebook/notes'))
  project.write('.codebook/notes/retry.md', '---\ntitle: Retry\ncode: [store/store.go#Store.Gone]\n---\n')
  const book = await project.read()
  assert.deepEqual(found(book, 'note'), ['notes/retry.md: waits to become a chapter'])
  assert.match(found(book, 'warning')[0], /names "store\/store\.go#Store\.Gone"/)
})

test('the map, the gaps and the difference', async () => {
  const book = await sample().read()
  const uses = Object.fromEntries(packagesOf(book.project).nodes.map((node) => [node.folder, [...node.uses]]))
  assert.deepEqual(uses, { 'cmd/app': ['store'], store: [], 'web/Actions': [] })
  assert.equal(gaps(book).some(({ symbol }) => symbol.id === 'Store.Save'), false)
  assert.deepEqual(difference(['a', 'b', 'c'], ['a', 'x', 'c']), [[' ', 'a'], ['-', 'b'], ['+', 'x'], [' ', 'c']])
})

test('the server builds again after a change and only answers this computer', async (t) => {
  const project = sample()
  const output = path.join(project.root, '.codebook/../out')
  t.mock.method(console, 'log', () => {})
  const server = await startServer({ port: 0, folders: () => [path.join(project.root, '.codebook')], output: path.resolve(output) })
  t.after(() => server.close())
  const { port } = server.address()
  const slug = (await project.read()).slug
  const ask = (url, { method = 'GET', headers = {} } = {}) =>
    new Promise((resolve, reject) => {
      http.request({ host: '127.0.0.1', port, path: url, method, headers, agent: false }, async (response) => resolve({ status: response.statusCode, body: (await response.toArray()).join('') })).on('error', reject).end()
    })

  assert.match((await ask(`/${slug}/saving.html`)).body, /How it is saved/)
  project.change('.codebook/chapters/saving.md', 'How it is saved', 'How it is kept')
  assert.match((await ask(`/${slug}/saving.html`)).body, /How it is kept/)
  project.change('store/store.go', ') Save(', ') Keep(')
  assert.match((await ask(`/${slug}/saving.html`)).body, /not true any more/)

  assert.equal((await ask('/', { headers: { host: 'evil.example' } })).status, 403)
  assert.equal((await ask(`/open?book=${slug}&file=store/store.go&line=1`, { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.equal((await ask('/..%2f..%2f..%2f..%2fetc%2fpasswd')).status, 404)
  assert.ok(existsSync(path.resolve(output, slug, 'saving.html')))
})

function shop() {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-shop-'))
  copies.push(root)
  cpSync(new URL('../shop', import.meta.url), root, { recursive: true })
  return { root, read: () => readBook(path.join(root, '.codebook')), edit: (name, change) => writeFileSync(path.join(root, name), change(readFileSync(path.join(root, name), 'utf8'))) }
}

test('the program finds what runs in a Laravel project', async () => {
  const { inventory, problems } = await shop().read()
  assert.deepEqual(problems, [])
  const short = (kind) => inventory[kind].map(({ name, fact, about }) => [name, fact, about])
  assert.deepEqual(short('commands'), [['shop:close-day', '{--date= : the day to close}', 'Close the till and announce the totals'], ['shop:open', '{till}', 'Open one till']])
  assert.deepEqual(short('schedule'), [['CloseDay', "dailyAt('23:30'), withoutOverlapping()", 'Close the till and announce the totals']])
  assert.deepEqual(short('jobs'), [['SendOrderToKitchen', 'tries 3', '']])
  assert.deepEqual(short('observers'), [['OrderObserver', 'updated', '']])
  assert.deepEqual(short('listeners'), [['MailDailyTotals', 'after DayClosed', 'Mails the totals of the day to the manager.']])
  assert.deepEqual(inventory.packages.map(({ name, fact }) => [name, fact]), [['laravel/framework', 'v13.17.0'], ['laravel/horizon', 'v5.40.0']])
})

test('a list shows first what the chapter says something about, and folds away the rest', async () => {
  const project = shop()
  project.edit('.codebook/chapters/what-runs.md', (text) => `${text}\n\n\`\`\`list\nof: jobs\n\`\`\`\n`)
  project.edit('app/Jobs/SendOrderToKitchen.php', (text) => `${text}\nclass CleanUp implements \\Illuminate\\Contracts\\Queue\\ShouldQueue { public function handle(): void {} }\n`)
  const page = (await renderBook(await project.read())).get('what-runs.html')
  assert.match(page, /SendOrderToKitchen[\s\S]*<details class="rest"><summary>.*1 other in the project<\/summary>[\s\S]*CleanUp/)
})

test('a list notices what is new, what is gone, and what documentation forgets', async () => {
  const project = shop()
  project.edit('app/Jobs/SendOrderToKitchen.php', (text) => text.replace('class SendOrderToKitchen', 'class TellKitchen'))
  const errors = found(await project.read(), 'error')
  assert.ok(errors.includes('what-runs: says something about "SendOrderToKitchen", which is not one of the jobs any more'), errors.join('\n'))
  assert.match(found(await project.read(), 'warning').join('\n'), /lists jobs without a word about TellKitchen/)

  project.edit('.codebook/chapters/what-runs.md', (text) => text.replace(/```list\nof: jobs[\s\S]*?```/, ''))
  assert.match(found(await project.read(), 'warning').join('\n'), /jobs: no chapter mentions TellKitchen/)
  project.edit('.codebook/book.json', (text) => text.replace('"documentation"', '"learn"'))
  assert.doesNotMatch(found(await project.read(), 'warning').join('\n'), /no chapter mentions/)
  project.edit('.codebook/book.json', (text) => text.replace('"learn"', '"quick"'))
  assert.match(found(await project.read(), 'error')[0], /the mode is "quick"/)
})

test('JavaScript: names, uses across files and what is hidden inside', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-js-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(path.join(root, 'shop.js'), "import { price as cost } from './price.js'\nimport * as tax from './tax.js'\n// Adds up.\nexport async function total(cart) {\n  const log = cost(cart)\n  return tax.add(log)\n}\nexport class Cart { add(item) { return total(item) } }\nexport const rules = { check(cart) { return total(cart) }, limit: 3 }\nconst log = () => rules.check()\n")
  writeFileSync(path.join(root, 'price.js'), 'export const price = (cart) => cart.length\n')
  writeFileSync(path.join(root, 'tax.js'), ';(() => { function hidden() {} })()\nexport function add(sum) { return sum }\n')
  writeFileSync(path.join(root, 'small.js'), `function squeezed(){${'a();'.repeat(600)}}`)
  const project = await readProject(root)
  const uses = (id) => [...project.symbols.find((symbol) => symbol.id === id).uses].map(([target]) => `${target.file.name}#${target.id}`).sort()
  assert.deepEqual(project.symbols.map((symbol) => symbol.id).sort(), ['Cart', 'Cart.add', 'add', 'hidden', 'log', 'price', 'rules', 'rules.check', 'total'])
  assert.deepEqual(uses('total'), ['price.js#price', 'tax.js#add'])
  assert.deepEqual(uses('log'), ['shop.js#rules', 'shop.js#rules.check'])
  assert.equal(project.symbols.find((symbol) => symbol.id === 'total').doc, 'Adds up.')
  assert.deepEqual([...(await readProject(root, ['price.js'])).files.keys()], ['price.js'])
})

test('the skills are copied, and never over something else without being told to', (t) => {
  const home = mkdtempSync(path.join(tmpdir(), 'codebook-home-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const run = (...options) => execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'engine/cli.js', 'skills', ...options], { env: { ...process.env, CLAUDE_CONFIG_DIR: home }, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  const file = path.join(home, 'skills/writing-codebook/SKILL.md')
  assert.match(run(), /writing-codebook: copied/)
  assert.match(run(), /writing-codebook: up to date/)
  writeFileSync(file, 'my own')
  assert.throws(() => run())
  assert.equal(readFileSync(file, 'utf8'), 'my own')
  assert.match(run('--force'), /writing-codebook: copied/)
  assert.notEqual(readFileSync(file, 'utf8'), 'my own')
})

test('a call that could mean two methods is a possible use of both, and of none when there are four', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-guess-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const classes = (names, method) => names.map((name) => `class ${name} { public function ${method}() {} }`).join('\n')
  writeFileSync(path.join(root, 'a.php'), `<?php\n${classes(['A', 'B'], 'send')}\n${classes(['C', 'D', 'E', 'F'], 'run')}\nclass User { public function go($x) { $x->send(); $x->run(); } }\n`)
  const project = await readProject(root)
  assert.deepEqual([...project.symbols.find((symbol) => symbol.id === 'User.go').uses].map(([target, isCertain]) => [target.id, isCertain]), [['A.send', false], ['B.send', false]])
})

test('reads the named form of a signature, and the timing around a group', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-schedule-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(path.join(root, 'Close.php'), "<?php\nnamespace App;\nuse Illuminate\\Console\\Command;\n#[Signature(signature: 'orders:close {--force}')]\n#[Description(description: 'Closes orders')]\nclass Close extends Command { public function handle() {} }\n")
  writeFileSync(path.join(root, 'console.php'), "<?php\nuse App\\Close;\nSchedule::weekdays()->onOneServer()->group(function (): void {\n    Schedule::command(Close::class)->dailyAt('01:15');\n});\nSchedule::command('other')->daily();\n")
  const found = inventoryOf(await readProject(root), [])
  assert.deepEqual(found.commands.map(({ name, fact, about }) => [name, fact, about]), [['orders:close', '{--force}', 'Closes orders']])
  assert.deepEqual(found.schedule.map(({ name, fact, about }) => [name, fact, about]), [['Close', "dailyAt('01:15'), onOneServer(), weekdays()", 'Closes orders'], ['other', 'daily()', '']])
})

test('every page shows in the contents where the reader is', async () => {
  const book = await sample().read()
  for (const [name, html] of await renderBook(book)) {
    if (!name.endsWith('.html')) continue
    const list = String(html).split('class="nav-list"')[1].split('</nav>')[0]
    assert.equal(list.match(/aria-current/g)?.length, 1, name)
  }
})

test('every link goes somewhere, and every button does something', async () => {
  const pages = await renderBook(await sample().read())
  assert.deepEqual(deadLinks(pages), [])
  const script = readFileSync(new URL('../../assets/app.js', import.meta.url), 'utf8')
  for (const [name, html] of pages) {
    if (!name.endsWith('.html')) continue
    for (const [button, attributes] of html.matchAll(/<button\b([^>]*)>/g)) {
      assert.ok([...attributes.matchAll(/ (data-[a-z-]+)/g)].some(([, hook]) => script.includes(`[${hook}`)) || / class="answer"/.test(attributes), `${name}: nothing listens to ${button}`)
    }
  }
  pages.set('saving.html', pages.get('saving.html') + '<a href="gone.html">x</a><a href="checking.html#gone">y</a><a>z</a>')
  assert.deepEqual(deadLinks(pages).map(({ href }) => href), ['gone.html', 'checking.html#gone', ''])
})

// A small project of its own for each language: { file: text }.
async function projectOf(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-'))
  copies.push(root)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    writeFileSync(path.join(root, name), text)
  }
  return { project: await readProject(root) }
}

test('Dart: members, types that are stated or made, and what an import brings', async () => {
  const book = await projectOf({
    'pubspec.yaml': 'name: shop\n',
    'lib/api.dart': "/// Talks to the shop.\nclass Api extends Base {\n  Api._();\n  static final one = Api._();\n  @override\n  Future<int> load() async => _read();\n  int _read() => 1;\n}\nclass Base { void close() {} }\nclass Other { void close() {} }\n",
    'lib/all.dart': "export 'api.dart';\n",
    'lib/main.dart': "import 'package:shop/all.dart';\nimport 'api.dart' as api;\ntypedef Clip = ({String? text});\n/// Shows.\nclass Home { Home(this.source); final Api source;\n void show(Other close) { source.close(); final made = Api._(); made.load(); api.Other(); close.close(); unknown.load(); [1, ?made]; } }\n",
  })
  assert.deepEqual(Object.keys(usesOf(book, 'Home.show')).sort(), ['Api', 'Api._', 'Api.load', 'Base.close', 'Other', 'Other.close'])
  assert.deepEqual(usesOf(book, 'Api.load'), { 'Api._read': true })
  const api = book.project.symbols.find((symbol) => symbol.id === 'Api')
  assert.equal(api.doc, 'Talks to the shop.')
  assert.equal(book.project.symbols.find((symbol) => symbol.id === 'Api.load').signature, 'Future<int> load() async => _read();'.slice(0, 18))
})

test('Kotlin: companions, nested classes, inherited members and the two spots its parser cannot read', async () => {
  const book = await projectOf({
    'app/src/main/kotlin/a/Engine.kt': 'package a.core\n\nopen class Base { fun stop() {} }\nclass Engine(val name: String) : Base() {\n    var isOn = false; private set\n    fun run(): Engine = this\n    companion object { const val MAX = 3; fun make() = Engine("x") }\n    class Rule {\n        fun fits() = true\n    }\n}\n',
    'app/src/main/kotlin/a/Service.kt': 'package a\n\nimport a.core.Engine as E\n\nclass Service(private val engine: E) {\n    private val open = HashMap<Int, Int>()\n    fun go(other: Other) { engine.run().stop(); E.make(); open.remove(E.MAX); E.Rule().fits(); help(); other.stop() }\n    private fun help() = Unit\n}\nclass Other { fun stop() {} }\n',
  })
  assert.deepEqual(Object.keys(usesOf(book, 'Service.go')).sort(), ['Base.stop', 'Engine', 'Engine.MAX', 'Engine.Rule', 'Engine.Rule.fits', 'Engine.make', 'Engine.run', 'Other', 'Other.stop', 'Service.help'])
  assert.ok([...book.project.files.values()].every((file) => file.uses.every((use) => !file.text.slice(use.start, use.end).includes('opem'))))
})

test('Dart: calls in a row on the same object are uses of its members', async () => {
  const book = await projectOf({
    'pubspec.yaml': 'name: shop\n',
    'lib/a.dart': 'class Till { void open() {} void close() {} }\nclass Day { void run(Till till) { till..open()..close(); } }\n',
  })
  assert.deepEqual(Object.keys(usesOf(book, 'Day.run')).sort(), ['Till', 'Till.close', 'Till.open'])
})

test('Kotlin: the values of an enum are names of their own, and have its type', async () => {
  const book = await projectOf({
    'app/src/main/kotlin/a/State.kt': 'package a\n\nenum class State {\n    OPEN, CLOSED;\n    fun label() = name\n}\nclass Door { fun show() { State.OPEN.label() } }\n',
  })
  assert.deepEqual(Object.keys(usesOf(book, 'Door.show')).sort(), ['State', 'State.OPEN', 'State.label'])
})

test('Python: methods, names from other files, what is hidden, and where a block ends', async () => {
  const files = {
    'shop/till.py': 'from .stock import Store as Shelf, count\nfrom . import stock\nimport json, os.path\n\nLIMIT, RATE = 3, 2\n\n@final\nclass Till(Shelf):\n    """Sells."""\n    OPEN = 1\n    def sell(self, other, *, close=None):\n        self.help(LIMIT)\n        stock.count(count=1)\n        Shelf.take(self)\n        other.help(); close(); json.load()\n        rows = [RATE for RATE in other]\n        if rows:\n            self.OPEN = 2\n            count(rows)\n    def help(self, n): return n\n\ndef load(): pass\ndef close(): pass\n',
    'shop/stock.py': '# How many there are.\ndef count(count=1): return count\nclass Store:\n    def take(self): pass\n',
  }
  const book = await projectOf(files)
  assert.deepEqual(Object.keys(usesOf(book, 'Till.sell')).sort(), ['LIMIT', 'Store', 'Store.take', 'Till.OPEN', 'Till.help', 'count'])
  assert.deepEqual(usesOf(book, 'count'), {})
  const find = (one, id) => one.project.symbols.find((symbol) => symbol.id === id)
  assert.equal(find(book, 'Till').doc, 'Sells.')
  assert.equal(find(book, 'count').doc, 'How many there are.')
  const moved = await projectOf({ ...files, 'shop/till.py': files['shop/till.py'].replace('            count(rows)', '        count(rows)') })
  const print = (one) => fingerprint(find(one, 'Till.sell').file, find(one, 'Till.sell'))
  assert.notEqual(print(book), print(moved))
})

test('TypeScript: short names from package.json, default exports and fields of "this"', async () => {
  const book = await projectOf({
    'package.json': '{ "imports": { "#services/*": "./app/services/*.js" } }',
    'app/services/pos.ts': 'export interface Line { id: number }\nexport default class Pos { list(): Line[] { return [] }\n close() {} }\n',
    'app/till.ts': "import PosService, { type Line } from '#services/pos'\nexport class Till { constructor(private pos: PosService) {}\n show(line: Line) { this.help(); const other = new PosService(); other.close(); return this.pos.list() }\n help() {} }\n",
  })
  assert.deepEqual(Object.keys(usesOf(book, 'Till.show')).sort(), ['Line', 'Pos', 'Pos.close', 'Pos.list', 'Till.help'])
})

test('an Android app: what the system starts, what it may do, and the packages of Flutter', async () => {
  const { project } = await projectOf({
    'pubspec.yaml': 'name: shop\ndependencies:\n  flutter:\n    sdk: flutter\n  http: ^1.2.0\n',
    'android/app/src/main/AndroidManifest.xml': '<manifest>\n<!-- <uses-permission android:name="android.permission.CAMERA"/> -->\n<uses-permission android:name="android.permission.INTERNET"/>\n<application><service android:name=".Work" android:exported="false">\n<intent-filter><action android:name="android.net.VpnService"/></intent-filter></service></application></manifest>',
    'packages/sms/nativephp.json': '{ "android": {\n"permissions": ["android.permission.READ_SMS"],\n"receivers": [{ "name": "shop.Incoming", "intent_filters": [{ "action": "android.provider.Telephony.SMS_RECEIVED" }] }] } }',
    'packages/broken/nativephp.json': '{ not json',
    'android/app/src/main/kotlin/Work.kt': 'package shop\n\n/** Keeps working. */\nclass Work {\n}\n',
  })
  const found = inventoryOf(project, readManifests(project.root, ['.']))
  assert.deepEqual(found.permissions.map(({ name, line }) => [name, line]), [['INTERNET', 3], ['READ_SMS', 2]])
  assert.deepEqual(found.android.map(({ name, fact, about }) => [name, fact, about]), [['Work', 'service, VpnService', 'Keeps working.'], ['Incoming', 'receiver, SMS_RECEIVED', '']])
  assert.deepEqual(found.packages.map(({ name, fact }) => [name, fact]), [['http', '^1.2.0']])
})

test('check says when nobody keeps the code that chapters were written about', () => {
  const { root } = sample()
  rmSync(path.join(root, '.codebook/lock.json'), { force: true })
  const run = (command) => execFileSync(process.execPath, ['build/codebook.mjs', command, path.join(root, '.codebook')], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  assert.match(run('check'), /look at {2}lock\.json: is missing/)
})
