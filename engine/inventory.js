// What a newcomer has to know exists: commands, the schedule, jobs, observers, packages and so on. Found by reading the code,
// so that a list in a chapter is complete and stays true. Nothing here runs the project.
import fs from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'
import { walk } from './languages.js'

// title, what one of them is called, and whether documentation has to say something about each
export const sections = {
  commands: { title: 'Commands', one: 'Command', isVital: true },
  schedule: { title: 'Schedule', one: 'Runs by itself', isVital: true },
  jobs: { title: 'Jobs', one: 'Job', isVital: true },
  observers: { title: 'Observers', one: 'Observer', isVital: true },
  listeners: { title: 'Listeners', one: 'Listener', isVital: true },
  events: { title: 'Events', one: 'Event' },
  notifications: { title: 'Notifications', one: 'Notification' },
  mail: { title: 'Mail', one: 'Mail' },
  middleware: { title: 'Middleware', one: 'Middleware' },
  policies: { title: 'Policies', one: 'Policy' },
  providers: { title: 'Service providers', one: 'Provider' },
  models: { title: 'Models', one: 'Model' },
  resources: { title: 'Filament resources', one: 'Resource' },
  android: { title: 'What Android starts', one: 'Android starts it', isVital: true },
  permissions: { title: 'Permissions', one: 'Permission' },
  packages: { title: 'Packages', one: 'Package', isVital: true },
}

export function inventoryOf(project, manifests) {
  const found = Object.fromEntries(Object.keys(sections).map((kind) => [kind, []]))
  for (const file of project.files.values()) {
    if (/(^|\/)AndroidManifest\.xml$/.test(file.name) && !/\/src\/(debug|profile|test|androidTest)\//.test(file.name)) readAndroid(file, project, found)
    if (/(^|\/)nativephp\.json$/.test(file.name)) readPlugin(file, project, found)
    if (!file.tree || file.isTest || file.isSecret) continue
    if (file.name.endsWith('.go')) {
      const main = file.symbols.find((symbol) => symbol.id === 'main')
      if (main) found.commands.push({ name: path.posix.basename(file.folder), symbol: main, file, fact: '', about: main.doc })
      continue
    }
    for (const symbol of file.symbols) {
      const kind = kindOf(symbol, project)
      if (kind) found[kind].push({ name: symbol.id, symbol, file, fact: '', about: symbol.doc, ...detailsOf[kind]?.(symbol, project) })
    }
    if (/\bSchedule\b|\$schedule\b|Artisan::command/.test(file.text)) readCalls(file, found)
  }
  const known = new Map([...found.commands, ...found.jobs].flatMap((item) => [[item.name, item.about], [item.symbol?.id, item.about]]))
  for (const item of found.schedule) item.about = known.get(item.name.split(' ')[0]) ?? ''
  for (const manifest of manifests) found.packages.push(...packagesIn(manifest))
  return found
}

function kindOf(symbol, project) {
  if (symbol.node.type !== 'class_declaration' || /^\s*(#\[[\s\S]*?\]\s*)*(final\s+|readonly\s+)*abstract\b/.test(symbol.node.text)) return null
  const parents = ancestors(symbol, project)
  const is = (...names) => names.some((name) => parents.has(name))
  const isIn = (folder) => `/${symbol.file.folder}/`.includes(`/${folder}/`)
  if (is('Illuminate\\Console\\Command', 'Symfony\\Component\\Console\\Command\\Command')) return 'commands'
  if (is('Illuminate\\Notifications\\Notification')) return 'notifications'
  if (is('Illuminate\\Mail\\Mailable')) return 'mail'
  if (is('Illuminate\\Support\\ServiceProvider') || (isIn('Providers') && symbol.id.endsWith('Provider'))) return 'providers'
  if (is('Filament\\Resources\\Resource')) return 'resources'
  if (/.Observer$/.test(symbol.id)) return 'observers'
  if (/.Policy$/.test(symbol.id)) return 'policies'
  if (isIn('Listeners') && project.byKey.has(`${symbol.key}.handle`)) return 'listeners'
  if (isIn('Events')) return 'events'
  if (isIn('Middleware') && project.byKey.has(`${symbol.key}.handle`)) return 'middleware'
  if (is('Illuminate\\Contracts\\Queue\\ShouldQueue') || isIn('Jobs')) return 'jobs'
  if (is('Illuminate\\Database\\Eloquent\\Model', 'Illuminate\\Foundation\\Auth\\User', 'Illuminate\\Database\\Eloquent\\Relations\\Pivot') || (/\/Models$/.test(`/${symbol.file.folder}`) && symbol.parents.length)) return 'models'
  return null
}

function ancestors(symbol, project) {
  const found = new Set()
  const next = [...symbol.parents]
  while (next.length) {
    const name = next.pop()
    if (found.has(name)) continue
    found.add(name)
    next.push(...(project.byKey.get(name)?.parents ?? []))
  }
  return found
}

const detailsOf = {
  commands({ id, node, doc }) {
    const text = node.text
    const signature = valueOf(text, 'signature', 'Signature') ?? text.match(/#\[AsCommand\(\s*(?:name:\s*)?(['"])(.*?)\1/)?.[2] ?? valueOf(text, 'name') ?? id
    const [name, ...rest] = signature.trim().split(/\s+/)
    return { name, fact: rest.join(' '), about: valueOf(text, 'description', 'Description') || doc }
  },
  jobs({ node }) {
    const text = node.text
    const settings = [...text.matchAll(/(?:public|protected)\s+(?:[?\w|]+\s+)?\$(queue|connection|tries|timeout|backoff)\s*=\s*([^;]+);/g), ...text.matchAll(/#\[(Queue|Connection|Tries|Timeout|Backoff)\(([^)]*)\)\]/g), ...text.matchAll(/\$this->on(Queue|Connection)\(([^)]*)\)/g)]
    return { fact: settings.map(([, name, value]) => `${name.toLowerCase()} ${value.trim().replace(/^['"]|['"]$/g, '')}`).join(', ') }
  },
  observers(symbol) {
    const methods = symbol.file.symbols.filter((each) => each.id.startsWith(`${symbol.id}.`) && each.method && !each.isPrivate && each.method !== '__construct')
    return { fact: methods.map((each) => each.method).join(', ') }
  },
  listeners(symbol, project) {
    const type = project.byKey.get(`${symbol.key}.handle`).node.childForFieldName('parameters')?.namedChildren[0]?.childForFieldName('type')?.text
    return { fact: type ? `after ${type.split('\\').at(-1)}` : '' }
  },
}

const valueOf = (text, property, attribute) =>
  text.match(new RegExp(`\\$${property}\\s*=\\s*(['"])([\\s\\S]*?)\\1\\s*;`))?.[2] ?? (attribute && text.match(new RegExp(`#\\[${attribute}\\(\\s*(?:\\w+:\\s*)?(['"])([\\s\\S]*?)\\1`))?.[2])

// `Schedule::command('x')->daily()` and `Artisan::command('x', ...)->purpose('y')`
function readCalls(file, found) {
  walk(file.tree.rootNode, (node) => {
    if (node.type !== 'expression_statement') return
    const chain = []
    let call = node.namedChildren[0]
    while (call?.type === 'member_call_expression' && call.childForFieldName('object').type !== 'variable_name') {
      chain.unshift(call)
      call = call.childForFieldName('object')
    }
    const owner = (call?.childForFieldName('scope') ?? call?.childForFieldName('object'))?.text.split('\\').at(-1)
    const name = call?.childForFieldName('name')?.text
    const first = call?.childForFieldName('arguments')?.namedChildren[0]?.text ?? ''
    const line = node.startPosition.row + 1
    if (owner === 'Artisan' && name === 'command') {
      const [title, ...rest] = unquoted(first).split(/\s+/)
      const purpose = chain.find((each) => /^(purpose|describe)$/.test(each.childForFieldName('name').text))
      found.commands.push({ name: title, file, line, fact: rest.join(' '), about: purpose ? unquoted(purpose.childForFieldName('arguments').namedChildren[0]?.text ?? '') : '' })
    }
    if ((owner === 'Schedule' || owner === '$schedule') && /^(command|job|call|exec)$/.test(name)) {
      const target = first.match(/^(?:new\s+)?\\?([\w\\]+)(?:::class|\(|$)/)?.[1].split('\\').at(-1)
      const isInline = /^(static\s+)?(function|fn)\b/.test(first)
      const when = [...chain, ...groupsAround(node)].map(callText).join(', ')
      found.schedule.push({ name: /^['"]/.test(first) ? unquoted(first) : isInline || !target ? `${path.posix.basename(file.name)}, line ${line}` : target, file, line, fact: when, about: '' })
    }
  })
}

// The parts of an Android app that the system may start without anybody opening it, and what it may do.
function readAndroid(file, project, found) {
  const text = file.text.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ' '))
  for (const { 1: kind, 2: settings, 3: inside = '', index } of text.matchAll(/<(uses-permission|service|receiver|provider|activity)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
    const full = settings.match(/android:name="([^"]+)"/)?.[1]
    if (!full) continue
    const line = file.text.slice(0, index).split('\n').length
    if (kind === 'uses-permission') {
      if (!/tools:node="remove"/.test(settings)) found.permissions.push({ name: full.split('.').at(-1), file, line, fact: settings.match(/maxSdkVersion="(\d+)"/) ? `up to Android API ${settings.match(/maxSdkVersion="(\d+)"/)[1]}` : '', about: '' })
      continue
    }
    addStarted(kind, full, [...inside.matchAll(/<action\b[^>]*android:name="([^"]+)"/g)].map(([, action]) => action), file, line, project, found)
  }
}

// A plugin of NativePHP says the same in JSON, and the build writes it in the manifest.
function readPlugin(file, project, found) {
  let android
  try {
    android = JSON.parse(file.text).android ?? {}
  } catch {
    return
  }
  const lineOf = (name) => file.text.slice(0, file.text.indexOf(`"${name}"`)).split('\n').length
  for (const name of android.permissions ?? []) found.permissions.push({ name: name.split('.').at(-1), file, line: lineOf(name), fact: '', about: '' })
  for (const [kind, all] of Object.entries({ service: android.services, receiver: android.receivers, provider: android.providers, activity: android.activities })) {
    for (const { name, intent_filters: filters = [] } of all ?? []) addStarted(kind, name, filters.flatMap(({ action }) => action ?? []), file, lineOf(name), project, found)
  }
}

function addStarted(kind, full, wanted, file, line, project, found) {
  const name = full.split('.').at(-1)
  const actions = wanted.map((action) => action.split('.').at(-1))
  const symbol = project.symbols.find((each) => each.id === name && /\.kt$/.test(each.file.name))
  // A screen, or a widget that Android redraws: nobody needs to be told what that is.
  found.android.push({ name, symbol, file: symbol?.file ?? file, line: symbol ? undefined : line, fact: [kind, ...actions].join(', '), about: symbol?.doc ?? '', isPlain: kind === 'activity' || actions.join() === 'APPWIDGET_UPDATE' })
}

const callText = (call) => `${call.childForFieldName('name').text}${call.childForFieldName('arguments').text}`.replace(/\s+/g, ' ')

// `Schedule::weekdays()->onOneServer()->group(function () { ... })` also decides when the tasks inside it run.
function groupsAround(node) {
  const found = []
  for (let at = node.parent; at; at = at.parent) {
    if (at.type !== 'member_call_expression' || at.childForFieldName('name').text !== 'group') continue
    for (let call = at.childForFieldName('object'); /^(member|scoped)_call_expression$/.test(call?.type); call = call.childForFieldName('object') ?? null) found.push(call)
  }
  return found
}

const unquoted = (text) => text.replace(/^(['"])([\s\S]*)\1$/, '$2').trim()

// Composer, npm, Go and Flutter. Only what the project asks for itself, without the tools for development.
export function readManifests(root, sources) {
  const folders = new Set(['.'])
  for (const source of sources) for (let at = path.posix.normalize(source); at !== '.' && !at.startsWith('..'); at = path.posix.dirname(at)) if (fs.statSync(path.join(root, at), { throwIfNoEntry: false })?.isDirectory()) folders.add(at)
  const read = (name) => {
    const file = path.join(root, name)
    return fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ? fs.readFileSync(file, 'utf8') : null
  }
  return [...folders].sort().flatMap((folder) =>
    ['composer.json', 'package.json', 'go.mod', 'pubspec.yaml'].flatMap((base) => {
      const name = path.posix.join(folder, base)
      const text = read(name)
      const lock = base === 'composer.json' ? path.posix.join(folder, 'composer.lock') : null
      return text === null ? [] : [{ name, base, text, lock: lock && read(lock), files: [name, ...(lock ? [lock] : [])] }]
    }),
  )
}

function packagesIn({ name, base, text, lock }) {
  if (base === 'go.mod') return [...text.matchAll(/^(?:require\s+)?\s*([\w.-]+\.[\w-]+\/\S+)\s+(v\S+)\s*$/gm)].map(([, each, version]) => ({ name: each, fact: version, about: '', from: name }))
  if (base === 'pubspec.yaml') return Object.entries(parse(text)?.dependencies ?? {}).filter(([, version]) => !version?.sdk).map(([each, version]) => ({ name: each, fact: typeof version === 'string' ? version : '', about: '', from: name }))
  const installed = new Map((lock ? JSON.parse(lock).packages ?? [] : []).map((each) => [each.name, each]))
  const { require: asked, dependencies } = JSON.parse(text)
  return Object.entries((base === 'composer.json' ? asked : dependencies) ?? {})
    .filter(([each]) => base !== 'composer.json' || each.includes('/'))
    .map(([each, version]) => ({ name: each, fact: installed.get(each)?.version ?? String(version), about: installed.get(each)?.description ?? '', from: name }))
}
