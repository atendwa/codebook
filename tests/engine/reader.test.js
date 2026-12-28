import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const script = readFileSync('assets/app.js', 'utf8')

// As much of a browser as a shelf with one card needs.
function shelf(stored) {
  const storage = new Map(stored ? [['codebook:shop', JSON.stringify(stored)]] : [])
  const label = {}
  const classes = new Set()
  const attributes = {}
  const button = {
    dataset: { mark: 'shop', title: 'Shop', slugs: 'one two' },
    classList: { toggle: (name, isOn) => (isOn ? classes.add(name) : classes.delete(name)) },
    setAttribute: (name, value) => (attributes[name] = value),
    addEventListener: (_, listener) => (button.click = listener),
    querySelector: () => label,
  }
  const card = { dataset: {}, style: { setProperty: () => {} }, querySelector: () => button }
  const facts = { dataset: { book: 'shop', chapters: '2' }, textContent: '2 chapters', closest: () => card }
  const found = { '[data-book]': [facts], '[data-mark]': [button] }
  const media = { matches: false, addEventListener: () => {} }
  const document = { body: { dataset: {} }, documentElement: { dataset: {} }, querySelector: () => null, querySelectorAll: (selector) => found[selector] ?? [], dispatchEvent: () => {} }
  const localStorage = { getItem: (name) => storage.get(name) ?? null, setItem: (name, value) => storage.set(name, value) }
  vm.runInNewContext(script, { window: {}, document, localStorage, Event, matchMedia: () => media, addEventListener: () => {} })
  return { button, card, facts, label, attributes, kept: () => JSON.parse(storage.get('codebook:shop')) }
}

test('a book is marked as read from the shelf, and back', () => {
  const { button, card, facts, label, attributes, kept } = shelf()
  assert.deepEqual([facts.textContent, card.dataset.progress, label.textContent], ['2 chapters', 'new', 'Mark as read'])
  button.click()
  assert.deepEqual([facts.textContent, card.dataset.progress, label.textContent], ['2 of 2 chapters read', 'read', 'Mark as not read'])
  assert.equal(attributes['aria-label'], 'Mark as not read: Shop')
  assert.deepEqual(kept().read, { one: true, two: true })
  button.click()
  assert.deepEqual([facts.textContent, card.dataset.progress, kept().read], ['2 chapters', 'new', {}])
})

test('a click by mistake keeps what was read chapter by chapter, and the answers of the test', () => {
  const { button, card, facts, kept } = shelf({ read: { one: 'a1', gone: 'b2' }, test: { q: true } })
  assert.deepEqual([facts.textContent, card.dataset.progress], ['1 of 2 chapters read', 'started'])
  button.click()
  button.click()
  assert.deepEqual(kept(), { read: { one: 'a1', gone: 'b2' }, test: { q: true } })
})
