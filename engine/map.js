// Draws the folders of a project as layers: a folder stands above everything it uses.
import path from 'node:path'
import { esc } from './highlight.js'

const box = { width: 184, height: 56, gapX: 24, gapY: 64, perRow: 5 }

export function drawMap(nodes, within, linkOf) {
  const byFolder = new Map(nodes.map((node) => [node.folder, node]))
  const rows = layers(nodes, byFolder)
  const widest = Math.max(...rows.map((row) => row.length))
  const width = widest * (box.width + box.gapX) - box.gapX
  const height = rows.length * (box.height + box.gapY) - box.gapY + 24 // room for a line between two in the last row
  rows.forEach((row, y) => {
    const left = (width - (row.length * (box.width + box.gapX) - box.gapX)) / 2
    row.forEach((node, x) => Object.assign(node, { x: left + x * (box.width + box.gapX), y: y * (box.height + box.gapY) }))
  })

  const number = new Map(nodes.map((node, index) => [node.folder, index]))
  const edges = nodes.flatMap((node) => [...node.uses].map((folder) => edge(node, byFolder.get(folder), number)))
  const boxes = nodes.map((node) => {
    const parent = path.posix.relative(within || '.', path.posix.dirname(node.folder))
    const files = `${node.files} ${node.files === 1 ? 'file' : 'files'}`
    return `<a href="${linkOf(node.folder)}" data-node="${number.get(node.folder)}" aria-label="${esc(node.folder)}, ${files}"><rect x="${node.x}" y="${node.y}" width="${box.width}" height="${box.height}"/><text x="${node.x + 16}" y="${node.y + 24}" class="map-name">${esc(short(path.posix.basename(node.folder), 20))}</text><text x="${node.x + 16}" y="${node.y + 43}" class="map-files">${esc(short(parent && !parent.startsWith('..') ? parent : files, 24))}</text></a>`
  })
  return `<figure class="map"><div class="map-scroll" tabindex="0" role="group" aria-label="Map of the code"><svg viewBox="-2 -2 ${width + 4} ${height + 4}" style="width:${width + 4}px"><g class="edges">${edges.join('')}</g>${boxes.join('')}</svg></div><figcaption>Each folder stands above the folders it uses. Folders that use each other share a level. Point at one to see its connections, or choose it to read about it.</figcaption></figure>`
}

const short = (text, longest) => (text.length > longest ? `${text.slice(0, longest - 1)}…` : text)

function edge(from, to, number) {
  if (from.y === to.y) {
    const [x1, x2, y] = [from.x + box.width / 2, to.x + box.width / 2, from.y + box.height]
    return `<path data-from="${number.get(from.folder)}" data-to="${number.get(to.folder)}" d="M${x1} ${y}C${x1} ${y + 28} ${x2} ${y + 28} ${x2} ${y}"/>`
  }
  const isDown = to.y > from.y
  const [x1, y1] = [from.x + box.width / 2, isDown ? from.y + box.height : from.y]
  const [x2, y2] = [to.x + box.width / 2, isDown ? to.y : to.y + box.height]
  const bend = isDown ? box.gapY / 1.6 : -box.gapY / 1.6
  return `<path data-from="${number.get(from.folder)}" data-to="${number.get(to.folder)}" d="M${x1} ${y1}C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}"/>`
}

function layers(nodes, byFolder) {
  const reach = new Map(nodes.map((node) => [node, reachable(node, byFolder)]))
  // Folders that use each other, directly or in a circle, belong on the same row.
  const together = (a, b) => a === b || (reach.get(a).has(b) && reach.get(b).has(a))
  const depth = new Map()
  const below = (node) => {
    if (!depth.has(node)) depth.set(node, Math.max(0, ...[...reach.get(node)].filter((each) => !together(node, each)).map((each) => 1 + below(each))))
    return depth.get(node)
  }
  nodes.forEach(below)
  const highest = Math.max(...depth.values())
  const rows = Array.from({ length: highest + 1 }, (_, level) => nodes.filter((node) => depth.get(node) === highest - level))

  // Put each folder near the ones that use it, to keep the lines short.
  for (let index = 1; index < rows.length; index++) {
    const place = new Map(rows.slice(0, index).flatMap((row) => row.map((node, x) => [node, (x + 0.5) / row.length])))
    const centre = (node) => {
      const users = [...place].filter(([user]) => user.uses.has(node.folder)).map(([, x]) => x)
      return users.length ? users.reduce((sum, x) => sum + x, 0) / users.length : 0.5
    }
    rows[index].sort((a, b) => centre(a) - centre(b))
  }
  return rows.filter((row) => row.length).flatMap((row) => Array.from({ length: Math.ceil(row.length / box.perRow) }, (_, at) => row.slice(at * box.perRow, (at + 1) * box.perRow)))
}

function reachable(start, byFolder) {
  const found = new Set()
  const next = [start]
  while (next.length) {
    for (const folder of next.pop().uses) {
      const node = byFolder.get(folder)
      if (!found.has(node)) next.push(node)
      found.add(node)
    }
  }
  return found
}
