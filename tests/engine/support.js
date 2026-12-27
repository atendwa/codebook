import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after } from 'node:test'
import { readBook } from '../../engine/book.js'

export const copies = []
after(() => copies.forEach((folder) => rmSync(folder, { recursive: true })))

export function sample() {
  const root = mkdtempSync(path.join(tmpdir(), 'codebook-'))
  copies.push(root)
  cpSync(new URL('../sample', import.meta.url), root, { recursive: true })
  const book = path.join(root, '.codebook')
  return {
    root,
    read: () => readBook(book),
    write: (name, text) => writeFileSync(path.join(root, name), text),
    change: (name, from, to) => {
      const text = readFileSync(path.join(root, name), 'utf8')
      assert.ok(text.includes(from), `${name} has no "${from}"`)
      writeFileSync(path.join(root, name), text.replace(from, () => to))
    },
  }
}
export const found = (book, level) => book.problems.filter((problem) => problem.level === level).map(({ where, text }) => `${where}: ${text}`)
