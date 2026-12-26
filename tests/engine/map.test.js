import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawMap } from '../../engine/map.js'

const draw = (uses, within = '.') => {
  const nodes = Object.entries(uses).map(([folder, used]) => ({ folder, files: used.length + 1, uses: new Set(used) }))
  const html = drawMap(nodes, within, (folder) => `#${folder}`)
  const boxes = [...html.matchAll(/aria-label="([^",]+), [^"]*"><rect x="([\d.]+)" y="([\d.]+)"/g)]
  return { html, at: Object.fromEntries(boxes.map(([, folder, x, y]) => [folder, { x: Number(x), y: Number(y) }])) }
}

test('a folder stands above everything it uses, also through another folder', () => {
  const { at } = draw({ store: [], http: ['orders', 'store'], orders: ['store'] })
  assert.ok(at.http.y < at.orders.y)
  assert.ok(at.orders.y < at.store.y)
})

test('folders that use each other in a circle share a level', () => {
  const { at } = draw({ a: ['b'], b: ['c'], c: ['a', 'low'], low: [] })
  assert.equal(new Set([at.a.y, at.b.y, at.c.y]).size, 1)
  assert.ok(at.low.y > at.a.y)
})

test('a level with more than five folders goes on in the next row, and no two boxes overlap', () => {
  const { at } = draw(Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => [name, []])))
  const rows = Object.groupBy(Object.values(at), ({ y }) => y)
  assert.deepEqual(Object.values(rows).map((row) => row.length), [5, 2])
  assert.equal(new Set(Object.values(at).map(({ x, y }) => `${x}:${y}`)).size, 7)
})

test('a folder is drawn under the one that uses it, to keep the lines short', () => {
  const { at } = draw({ left: ['x'], right: ['y'], y: [], x: [] })
  assert.ok(at.left.x < at.right.x)
  assert.ok(at.x.x < at.y.x)
})

test('there is one line for each use, between the right two boxes', () => {
  const { html } = draw({ a: ['b', 'c'], b: ['c'], c: ['b'] })
  assert.deepEqual([...html.matchAll(/data-from="(\d)" data-to="(\d)"/g)].map(([, from, to]) => from + to).sort(), ['01', '02', '12', '21'])
})

test('names are shortened and safe, and the count says "file" for one', () => {
  const { html } = draw({ 'app/a-folder-with-a-very-long-name': [], 'app/<b>': ['app/a-folder-with-a-very-long-name'] }, 'app')
  assert.match(html, /class="map-name">a-folder-with-a-ver…</)
  assert.match(html, /class="map-files">1 file</)
  assert.match(html, /class="map-files">2 files</)
  assert.match(html, /class="map-name">&#60;b&#62;</)
})
