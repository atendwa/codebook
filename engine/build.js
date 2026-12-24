import fs from 'node:fs'
import path from 'node:path'
import { readBook, saveLock } from './book.js'
import { brokenHtml, renderBook, sharedFiles, shelfHtml, writeSite } from './render.js'

// Where each file of a book was read from, seen from the book, with its time and size. New files show as a change of their folder.
// The app that shows a book compares these with the files, and builds only when one differs.
export function stampOf(folder, { root, source, project, manifests } = {}) {
  const watched = new Set()
  for (const name of fs.readdirSync(folder, { recursive: true })) if (name !== 'lock.json') watched.add(path.join(folder, name))
  // Also a folder that is missing now: a container may not see it, while the computer that shares these pages does.
  if (root) for (const name of [source ?? []].flat()) watched.add(path.join(root, name))
  for (const file of project?.files.values() ?? []) {
    watched.add(path.join(root, file.name))
    for (let at = file.folder; at !== '.'; at = path.posix.dirname(at)) watched.add(path.join(root, at))
  }
  for (const name of manifests?.flatMap((each) => each.files) ?? []) watched.add(path.join(root, name))
  // The build writes lock.json into this folder, which changes the time of it.
  watched.delete(folder)
  return Object.fromEntries([...watched].map((each) => {
    const details = fs.statSync(each, { throwIfNoEntry: false })
    return [path.relative(folder, each), details ? `${Math.floor(details.mtimeMs)}:${details.isFile() ? details.size : ''}` : '']
  }))
}

export const isBroken = (book) => book.problems.some((problem) => problem.level === 'error')

// One book as a website of its own, for the Laravel package. A broken one leaves the earlier pages and adds broken.html.
export async function buildAlone(folder, output) {
  const book = Object.assign(await readBook(folder), { alone: true })
  fs.mkdirSync(output, { recursive: true })
  // Taken before the pages are made, so that a change in the meantime is noticed.
  const stamp = JSON.stringify(stampOf(folder, book))
  if (isBroken(book)) {
    fs.writeFileSync(path.join(output, 'broken.html'), brokenHtml(book))
    for (const [name, contents] of sharedFiles()) {
      fs.mkdirSync(path.join(output, 'assets'), { recursive: true })
      fs.writeFileSync(path.join(output, 'assets', name), contents)
    }
    fs.writeFileSync(path.join(output, 'stamp.json'), stamp)
    return book
  }
  try {
    saveLock(book)
  } catch (error) {
    if (!/^(EACCES|EROFS|EPERM)$/.test(error.code)) throw error
    console.error(`${path.join(folder, 'lock.json')} cannot be written here, so changed code is not noticed. Build once from the terminal.`)
  }
  const assets = [...sharedFiles()].map(([name, contents]) => [`assets/${name}`, contents])
  writeSite(output, new Map([...(await renderBook(book)), ...assets, ['stamp.json', stamp]]))
  return book
}

// A book with an error is not written. What was built before stays, and the shelf says why.
export async function buildBooks(folders, shelf, output) {
  const books = []
  for (const folder of folders) {
    const book = await readBook(folder)
    if (!isBroken(book)) {
      saveLock(book)
      writeSite(path.join(output, book.slug), await renderBook(book))
    }
    books.push(book)
  }
  const others = await Promise.all(shelf.filter((folder) => !folders.includes(folder)).map(readBook))
  writeSite(path.join(output, 'assets'), sharedFiles())
  // Not writeSite: it would remove the books beside it.
  fs.writeFileSync(path.join(output, 'index.html'), shelfHtml([...books, ...others].sort((a, b) => a.title.localeCompare(b.title))))
  return books
}
