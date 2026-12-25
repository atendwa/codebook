// Reads the source of a project: which files, which symbols are in them, and what uses what. Nothing here runs or changes the project.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { languages } from './languages.js'

// This file and the bundle of it are both one folder below the top, so this path is right for each. bundle.mjs puts the parser there.
const grammars = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'build/parser')
const { Parser, Language, Query } = createRequire(import.meta.url)(path.join(grammars, 'tree-sitter.cjs'))
const largestFile = 512 * 1024
const neverRead = /(^|\/)(\.env[^/]*|\.git|\.codebook|node_modules|vendor|storage|[^/]*\.(pem|key|p12|pfx|jks)|id_(rsa|ed25519|ecdsa)[^/]*)(\/|$)/
const secrets = [
  // With enough after it to be a real key: tests often hold a short, invented one.
  /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:[\s\\]|n)*(?:Proc-Type|[A-Za-z0-9+/=\s\\]{64})/,
  /\b(AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,}|github_pat_\w{40,}|xox[abprs]-[\w-]{20,}|sk-[\w-]{24,}|AIza[\w-]{35})/,
  /(password|passwd|secret|api_?key|token)["']?\s*(=>|:=|=|:)\s*["'](?=[^"'\s]*\d)(?=[^"'\s]*[a-z])[^"'\s$\\{}]{16,}["']/i,
]

// An address such as 'api/v1/auth/token' is only small letters, unlike a key that happens to have a slash.
const address = /(["'])\/?(?:[a-z\d_.-]{1,24}\/)+[a-z\d_.-]{1,24}\1/g

export const looksSecret = (text) => {
  const rest = text.replace(address, "''")
  return secrets.some((pattern) => pattern.test(rest))
}
export const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)

let parser
async function grammar(language) {
  if (!parser) {
    await Parser.init()
    parser = new Parser()
  }
  return (language.loaded ??= await Language.load(path.join(grammars, `tree-sitter-${language.grammar}.wasm`)))
}

export async function readProject(root, sources = ['.'], exclude = []) {
  const project = { root, files: new Map(), symbols: [], byKey: new Map(), methods: new Map() }
  project.goFolder = goFolders(project)

  for (const name of listFiles(root, sources, exclude)) {
    const text = readText(path.join(root, name))
    if (text === null) continue
    const language = languages[path.extname(name)]
    // Code that a program squeezed into long lines is not for reading.
    const isReadable = !name.endsWith('.blade.php') && !/^.{2000}/m.test(text)
    const file = { name, text, folder: path.posix.dirname(name), language: isReadable ? language : undefined, symbols: [], uses: [] }
    file.isTest = file.language?.isTest(name) ?? false
    file.isSecret = looksSecret(text)
    project.files.set(name, file)
  }

  const parsed = [...project.files.values()].filter((file) => file.language)
  for (const file of parsed) {
    const loaded = await grammar(file.language)
    parser.setLanguage(loaded)
    file.tree = parser.parse(file.language.forParser?.(file.text) ?? file.text)
    file.tree.textCallback = (index) => file.text.slice(index)
    file.language.prepare?.(file)
    file.imports = file.language.imports?.(file, project)
    for (const found of file.language.symbols(file)) {
      const symbol = { parents: [], ...found, file, uses: new Map() }
      describe(symbol)
      file.symbols.push(symbol)
      if (project.byKey.has(symbol.key)) continue
      project.byKey.set(symbol.key, symbol)
      if (symbol.method) project.methods.set(symbol.method, [...(project.methods.get(symbol.method) ?? []), symbol])
    }
  }
  project.symbols = parsed.flatMap((file) => file.symbols)
  for (const file of parsed) link(file, project)

  return project
}

export const lineOf = (text, index) => text.slice(0, index).split('\n').length

function describe(symbol) {
  const { node, file } = symbol
  const comments = []
  let before = node.previousNamedSibling
  while (isComment(before) && file.text.slice(before.endIndex, (comments[0] ?? node).startIndex).split('\n').length === 2 && isAlone(before, file)) {
    comments.unshift(before)
    before = before.previousNamedSibling
  }
  symbol.body ??= node.childForFieldName('body')
  const { body } = symbol
  symbol.name = symbol.nameNode ?? node.childForFieldName('name') ?? node.namedChildren.find((child) => child.childForFieldName('name')?.text === symbol.id)?.childForFieldName('name')
  symbol.start = lineOf(file.text, (comments[0] ?? node).startIndex)
  symbol.line = lineOf(file.text, symbol.name?.startIndex ?? node.startIndex)
  symbol.end = lineOf(file.text, node.endIndex)
  symbol.signature = (body ? file.text.slice(node.startIndex, body.startIndex) : node.text.split('\n')[0]).replace(/^(@\w+(\([^)]*\))?\s+)+/, '').replace(/\s+/g, ' ').trim()
  symbol.doc ||= comments
    .map((comment) => comment.text.replace(/^\/\*\*?|\*\/$|^\/\/\/?|^#+/g, ''))
    .join('\n')
    .split('\n')
    .map((line) => line.replace(/^\s*(\*|\/\/\/)?\s?/, '').trim())
    .filter((line) => line && !line.startsWith('@'))
    .join(' ')
}

// Each grammar has its own names for them: comment, block_comment, documentation_comment.
const isComment = (node) => /comment$/.test(node?.type ?? '')
const isAlone = (comment, file) => /(^|\n)[ \t]*$/.test(file.text.slice(0, comment.startIndex))

function link(file, project) {
  const owners = file.symbols.filter((symbol) => project.byKey.get(symbol.key) === symbol).sort((a, b) => a.node.endIndex - a.node.startIndex - (b.node.endIndex - b.node.startIndex))
  const seen = new Set()
  // The name in the code links to the first, and every one of them knows about this use.
  const add = (node, targets, isCertain) => {
    if (seen.has(node.startIndex)) return
    seen.add(node.startIndex)
    file.uses.push({ start: node.startIndex, end: node.endIndex, target: targets[0], isCertain })
    const owner = owners.find((symbol) => symbol.node.startIndex <= node.startIndex && node.endIndex <= symbol.node.endIndex)
    for (const target of targets) if (owner && owner !== target) owner.uses.set(target, owner.uses.get(target) || isCertain)
  }

  for (const symbol of file.symbols) if (symbol.name && project.byKey.get(symbol.key) === symbol) add(symbol.name, [symbol], true)
  for (const use of file.language.uses(file, project)) {
    const certain = use.key && project.byKey.get(use.key)
    if (certain) add(use.node, [certain], true)
    if (!use.method) continue
    const possible = (project.methods.get(use.method) ?? []).filter(
      (symbol) => symbol.file.language === file.language && (!symbol.isPrivate || symbol.file.folder === file.folder) && (file.isTest || !symbol.file.isTest),
    )
    // With more than three candidates, naming them says nothing.
    if (possible.length && possible.length <= 3) add(use.node, possible, false)
  }
  file.uses.sort((a, b) => a.start - b.start)
}

// Taken from the parsed code, so that comments and layout change nothing.
export function fingerprint(file, symbol) {
  if (!file.tree) return digest(file.text.split('\n').map((line) => line.trimEnd()).filter(Boolean).join('\n'))
  const parts = []
  const collect = (node) => {
    if (isComment(node)) return
    if (node.childCount === 0) {
      if (node.isNamed || node.text.trim()) parts.push(node.text)
      return
    }
    node.children.forEach(collect)
    // In Python only the indentation says where a block ends.
    if (node.type === 'block' && file.language.grammar === 'python') parts.push('end')
  }
  collect(symbol?.node ?? file.tree.rootNode)
  // A trailing comma is layout too: formatters add one when they break a line.
  return digest(parts.filter((part, index) => part !== ',' || !/^[)\]}]$/.test(parts[index + 1] ?? '')).join('\0'))
}

export async function findPlaces(project, pattern) {
  const places = []
  const reasons = []
  const all = [...new Set(Object.values(languages))]
  for (const language of all) {
    let query
    try {
      query = new Query(await grammar(language), pattern.startsWith('(') ? pattern : `(${pattern}) @it`)
    } catch (error) {
      reasons.push(error.message)
      continue
    }
    for (const file of project.files.values()) {
      if (file.language !== language || file.isTest || file.isSecret) continue
      const lines = new Set(query.captures(file.tree.rootNode).map(({ node }) => node.startPosition.row + 1))
      for (const line of lines) places.push({ file, line, text: file.text.split('\n')[line - 1].trim() })
    }
  }
  if (reasons.length === all.length) throw new Error(reasons[0])
  return places
}

function listFiles(root, sources, exclude) {
  const names = new Set()
  for (const source of sources) {
    const folder = path.resolve(root, source)
    if (path.relative(root, folder).startsWith('..')) throw new Error(`source "${source}" is outside the project`)
    if (!fs.existsSync(folder)) throw new Error(`source "${source}" does not exist in ${root}`)
    // One file, unless git ignores it.
    const [from, wanted] = fs.statSync(folder).isDirectory() ? [folder] : [path.dirname(folder), path.basename(folder)]
    for (const name of filesIn(from)) if (!wanted || name === wanted) names.add(path.relative(root, path.join(from, name)).split(path.sep).join('/'))
  }
  return [...names].filter((name) => !neverRead.test(name) && !exclude.some((pattern) => path.matchesGlob(name, pattern))).sort()
}

function filesIn(folder) {
  try {
    // Settings of the project must not make git start a program: core.fsmonitor can.
    const listed = execFileSync('git', ['-c', 'core.fsmonitor=false', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: folder, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 })
    return listed.toString().split('\0').filter(Boolean)
  } catch {
    return filesBelow(folder, '', ignoredAbove(folder))
  }
}

// For a container without git: what .gitignore names is left out here as well.
// Links are not followed: a package that is linked into vendor can lead back to where it started.
function filesBelow(folder, within, above) {
  const rules = [...above, ...ignoreRules(path.join(folder, within))]
  return fs.readdirSync(path.join(folder, within), { withFileTypes: true }).flatMap((each) => {
    const name = path.join(within, each.name)
    if (neverRead.test(name) || isIgnored(path.join(folder, name), each.isDirectory(), rules)) return []
    return each.isDirectory() ? filesBelow(folder, name, rules) : each.isFile() ? [name] : []
  })
}

// The rules of the folders above, up to the top of the repository.
function ignoredAbove(folder) {
  const above = path.dirname(folder)
  return above === folder || fs.existsSync(path.join(folder, '.git')) ? [] : [...ignoredAbove(above), ...ignoreRules(above)]
}

function ignoreRules(folder) {
  const file = path.join(folder, '.gitignore')
  if (!fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((line) => line.trimEnd()).filter((line) => line && !line.startsWith('#')).map((line) => {
    const pattern = line.replace(/^!/, '').replace(/\/$/, '')
    const glob = pattern.replace(/^\\(?=[#!])/, '').replace(/^\//, '').replace(/\*\*\/|\*\*|\*|\?|[.+^${}()|]/g, (part) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[part] ?? `\\${part}`).replaceAll('[!', '[^')
    return { folder, isKept: line.startsWith('!'), onlyFolders: line.endsWith('/'), matches: new RegExp(`^${pattern.includes('/') ? '' : '(?:.*/)?'}${glob}$`) }
  })
}

// The last rule that fits decides, as in git.
function isIgnored(file, isFolder, rules) {
  const rule = rules.findLast((each) => (isFolder || !each.onlyFolders) && each.matches.test(path.relative(each.folder, file).split(path.sep).join('/')))
  return rule !== undefined && !rule.isKept
}

function readText(target) {
  const details = fs.lstatSync(target, { throwIfNoEntry: false })
  if (!details?.isFile() || details.size > largestFile) return null
  const contents = fs.readFileSync(target)
  return contents.includes(0) ? null : contents.toString().replaceAll('\r\n', '\n')
}

// Import path -> folder in the project, by the nearest go.mod.
function goFolders(project) {
  const modules = new Map()
  const moduleOf = (folder) => {
    if (!modules.has(folder)) {
      const target = path.join(project.root, folder, 'go.mod')
      const name = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').match(/^module\s+(\S+)/m)?.[1] : undefined
      modules.set(folder, name ? { name, folder } : folder === '.' ? null : moduleOf(path.posix.dirname(folder)))
    }
    return modules.get(folder)
  }
  return (file, target) => {
    const found = moduleOf(file.folder)
    if (!found || (target !== found.name && !target.startsWith(`${found.name}/`))) return null
    return path.posix.join(found.folder, target.slice(found.name.length + 1))
  }
}
