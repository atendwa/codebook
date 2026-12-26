import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { frontMatter, readBook, rootOf, slugOf } from '../../engine/book.js'
import { snippet } from '../../engine/highlight.js'
import { readProject } from '../../engine/project.js'
import { renderBook } from '../../engine/render.js'
import { found, sample } from './support.js'

const saving = '.codebook/chapters/saving.md'

const mistakes = {
  'a chapter that is listed twice': ['.codebook/book.json', '["saving", "checking"]', '["saving", "checking", "saving"]', /lists the chapter "saving" twice/],
  'a chapter that does not exist': ['.codebook/book.json', '"checking"]', '"checking", "gone"]', /lists "gone", but chapters\/gone\.md does not exist/],
  'a chapter without a summary': [saving, 'summary: How it is saved.\n', '', /needs a title and a summary/],
  'a kind that does not exist': [saving, 'teaches:', 'kind: poem\nteaches:', /has the kind "poem"/],
  'lines at the top that cannot be read': [saving, 'title: Saving', 'title: "Saving', /the lines at the top cannot be read/],
  'a secret in the text': [saving, 'First.', 'First. AKIAIOSFODNN7EXAMPLQ', /looks like a secret/],
  'an aside nobody knows': [saving, '[!laravel]', '[!cobol]', /has an aside "cobol"/],
  'a question with an unknown line': [saving, 'why: See', 'hint: look\nwhy: See', /has a question with "hint"/],
  'a block with an unknown line': [saving, 'focus: os.WriteFile', 'colour: red', /has a codebook block with "colour"/],
  'a step that is gone': [saving, 'show: store/store.go#Store.Save\nfocus: os.WriteFile', 'step: store/store.go#Store.Gone | Gone', /follows "store\/store\.go#Store\.Gone"/],
  'a map of a folder without code': [saving, 'show: store/store.go#Store.Save\nfocus: os.WriteFile', 'map: nowhere', /has a map of "nowhere", which holds no code/],
  'a list of an unknown kind': [saving, 'First.', '```list\nof: dreams\n```', /has a list of "dreams"/],
  'a search that is not a pattern': [saving, 'teaches:', 'finds: "(no_such_node) @it"\nteaches:', /cannot search for/],
  'a picture that is not in images': [saving, 'First.', '![A shop](https://example.com/shop.png)', /has the picture "https:\/\/example\.com\/shop\.png"/],
}

for (const [name, [file, from, to, expected]] of Object.entries(mistakes)) {
  test(`${name} is an error`, async () => {
    const project = sample()
    project.change(file, from, to)
    assert.match(found(await project.read(), 'error').join('\n'), expected)
  })
}

test('what only looks forgotten is a warning', async () => {
  const project = sample()
  mkdirSync(path.join(project.root, '.codebook/images'))
  project.write('.codebook/images/shop.png', '')
  project.write('.codebook/chapters/extra.md', 'Not listed.')
  project.change(saving, 'First.', '![](../images/shop.png)')
  project.change(saving, 'teaches:', 'finds: enum_declaration\nteaches:')
  const book = await project.read()
  assert.deepEqual(found(book, 'error'), [])
  const warnings = found(book, 'warning').join('\n')
  assert.match(warnings, /extra\.md: is not in book\.json/)
  assert.match(warnings, /"\.\.\/images\/shop\.png" without a description/)
  assert.match(warnings, /finds nothing for "enum_declaration"/)
})

test('a book in docs/codebook belongs to the nearest project above it', () => {
  const { root } = sample()
  const folder = path.join(root, 'docs/codebook')
  mkdirSync(folder, { recursive: true })
  assert.equal(rootOf(folder), root)
  assert.equal(rootOf(path.join(root, 'web/.codebook')), path.join(root, 'web'))
  assert.equal(slugOf(folder), path.basename(root).toLowerCase().replace(/[^a-z0-9]+/g, '-'))
})

test('a chapter without lines at the top is all text', () => {
  assert.deepEqual(frontMatter('Only text.'), { data: {}, body: 'Only text.' })
  assert.deepEqual(frontMatter('---\r\ntitle: A\r\n---\r\nText.'), { data: { title: 'A' }, body: 'Text.' })
})

test('a chapter finds the places in the code, and folds away all but six', async () => {
  const project = sample()
  project.write('web/Many.php', `<?php\nclass Many {\n${Array.from({ length: 6 }, (_, index) => `public function m${index}() {}`).join('\n')}\n}\n`)
  project.change(saving, 'teaches:', 'finds: method_declaration\nteaches:')
  const book = await project.read()
  assert.deepEqual(book.problems, [])
  assert.equal(book.chapters[0].places.length, 12)
  assert.ok(book.chapters[0].places.every(({ text }) => text.includes('func')))
  assert.match((await renderBook(book)).get('saving.html'), /12 places.*Show the other 6/s)
})

test('a chapter shows a path through the code, and a map that leads to it', async () => {
  const project = sample()
  project.change(saving, 'show: store/store.go#Store.Save\nfocus: os.WriteFile', 'step: cmd/app/main.go#app.run | It **starts** here.\nstep: store/store.go | The whole file.')
  project.change('.codebook/chapters/checking.md', 'See [saving]', '```codebook\nmap:\n```\n\nSee [saving]')
  const book = await project.read()
  assert.deepEqual(found(book, 'error'), [])
  const pages = await renderBook(book)
  assert.match(pages.get('saving.html'), /<ol class="path"><li><p>It <strong>starts<\/strong> here\.<\/p><a class="use reference"[^>]*#app\.run"><code>app\.run<\/code>/)
  assert.match(pages.get('saving.html'), /<a class="reference"[^>]*><code>store\.go<\/code><\/a> <span class="where">store</)
  assert.match(pages.get('checking.html'), /<a href="[^"]*checking\.html" data-node="\d" aria-label="web\/Actions, 2 files"/)
  assert.match(pages.get('checking.html'), /<a href="[^"]*code\.html#store" data-node="\d" aria-label="store, 1 file"/)
})

test('headings get addresses of their own, and an exercise can be marked as done', async () => {
  const project = sample()
  project.change(saving, 'First.', '# Saving it\n\n## Again\n\n### Again\n\n> [!try]\n> Save something.\n\nSee [the store](store/store.go#Store.Save) and `Store.Save`.\n\n```php\n$a = 1;\n```')
  const page = (await renderBook(await project.read())).get('saving.html')
  assert.match(page, /<h2 id="saving-it">Saving it<\/h2>/)
  assert.match(page, /<h3 id="again-2">/)
  assert.match(page, /<li><a href="#again-2" class="deeper">Again<\/a>/)
  assert.match(page, /data-exercise="saving:1">Done/)
  assert.match(page, /<a href="[^"]*#Store\.Save" class="use" data-s="\d+">the store<\/a>/)
  assert.match(page, /<a class="use"[^>]*#Store\.Save"><code>Store\.Save<\/code><\/a>/)
  assert.match(page, /<figure class="example">/)
})

test('text in an unknown language is shown as it is, and safely', async () => {
  assert.equal(await snippet('a < b\n', 'nonsense'), 'a &#60; b')
})

test('each constant of a PHP class has a name of its own', async () => {
  const { root } = sample()
  writeFileSync(path.join(root, 'web/Limits.php'), '<?php\nfinal class Limits { public const LOW = 1, HIGH = 9; }\n')
  const names = (await readProject(root)).symbols.map(({ id }) => id)
  assert.ok(names.includes('Limits.LOW') && names.includes('Limits.HIGH'))
})

test('a note in the drawer that cannot be read is a warning, not an error', async () => {
  const project = sample()
  mkdirSync(path.join(project.root, '.codebook/notes'))
  project.write('.codebook/notes/broken.md', '---\ntitle: "Broken\n---\nText.')
  const book = await readBook(path.join(project.root, '.codebook'))
  assert.deepEqual(found(book, 'error'), [])
  assert.match(found(book, 'warning').join('\n'), /the lines at the top cannot be read/)
})
