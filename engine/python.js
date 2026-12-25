// Python says little about types. A use is linked when it is a name of this file or of an import, or follows "self" or a
// class or module by its name. What another object is, the code does not say, so nothing is guessed about it.
import path from 'node:path'
import { walk } from './languages.js'

const inside = (node) => (node.type === 'decorated_definition' ? node.childForFieldName('definition') : node)
const isAssignment = (node) => node.type === 'expression_statement' && node.namedChildren[0]?.type === 'assignment'

// The plain names in "a", "a, b" or "(a, *b)". Not those in "self.a" or "a[i]", which declare nothing.
function names(node) {
  if (node?.type === 'identifier') return [node]
  return /^(pattern_list|tuple_pattern|list_pattern|list_splat_pattern|dictionary_splat_pattern|as_pattern_target|tuple|list|expression_list)$/.test(node?.type ?? '') ? node.namedChildren.flatMap(names) : []
}

function docstring(definition) {
  const first = definition.childForFieldName('body')?.namedChildren.find((node) => node.type !== 'comment')
  const text = first?.type === 'expression_statement' && first.namedChildren[0]?.type === 'string' ? first.namedChildren[0].text : ''
  return text.replace(/^\w*("""|'''|"|')|("""|'''|"|')$/g, '').replace(/\s+/g, ' ').trim()
}

export const python = {
  grammar: 'python',
  isTest: (file) => /(^|\/)tests?\/|(^|\/)(test_[^/]*|[^/]*_test|conftest)\.py$/.test(file),

  symbols(file) {
    const symbols = []
    const read = (nodes, prefix) => {
      for (const node of nodes) {
        const definition = inside(node)
        if (/^(class|function)_definition$/.test(definition.type)) {
          const nameNode = definition.childForFieldName('name')
          const id = prefix + nameNode.text
          const body = definition.childForFieldName('body')
          const isClass = definition.type === 'class_definition'
          symbols.push({ id, key: `${file.name}:${id}`, node, nameNode, body, doc: docstring(definition), ...(isClass && { fields: new Map() }) })
          if (isClass) read(body.namedChildren, `${id}.`)
        }
        if (!isAssignment(node)) continue
        for (const nameNode of names(node.namedChildren[0].childForFieldName('left'))) symbols.push({ id: prefix + nameNode.text, key: `${file.name}:${prefix}${nameNode.text}`, node, nameNode })
      }
    }
    read(file.tree.rootNode.namedChildren, '')
    return symbols
  },

  uses(file, project) {
    const uses = []
    const keyOf = (name) => file.imports.get(name) ?? `${file.name}:${name}`
    const read = (top, owner) => {
      const definition = inside(top)
      if (definition.type === 'class_definition' && !owner) {
        const key = keyOf(definition.childForFieldName('name').text)
        const body = definition.childForFieldName('body')
        collect(definition.childForFieldName('superclasses'), new Set())
        for (const member of body.namedChildren) read(member, key)
        return
      }
      collect(top, definition.type === 'function_definition' ? localsOf(definition) : new Set(), owner)
    }
    const collect = (top, locals, owner) => {
      if (!top) return
      walk(top, (node) => {
        if (/^(import_statement|import_from_statement)$/.test(node.type)) return false
        if (node.type === 'attribute') {
          const [object, member] = [node.childForFieldName('object'), node.childForFieldName('attribute')]
          if (object.type !== 'identifier') return
          if (owner && object.text === 'self') uses.push({ node: member, key: `${owner}.${member.text}` })
          if (locals.has(object.text)) return
          const key = keyOf(object.text)
          uses.push({ node: member, key: key.endsWith(':*') ? key.replace(/\*$/, member.text) : `${key}.${member.text}` })
        }
        if (node.type !== 'identifier' || locals.has(node.text)) return
        if (node.parent.type === 'attribute' && node.parent.childForFieldName('attribute').id === node.id) return
        if (node.parent.type === 'keyword_argument' && node.parent.childForFieldName('name').id === node.id) return
        uses.push({ node, key: keyOf(node.text) })
      })
    }
    for (const node of file.tree.rootNode.namedChildren) read(node)
    return uses
  },

  // Name in this file -> the symbol it stands for, for files of this project.
  imports(file, project) {
    const imports = new Map()
    const find = (written) => {
      const dots = /^\.*/.exec(written)[0].length
      const folders = dots ? [path.posix.join(file.folder, ...Array(dots - 1).fill('..'))] : [file.folder, '.', 'src']
      const name = written.slice(dots).replaceAll('.', '/')
      return folders.flatMap((folder) => [path.posix.join(folder, `${name}.py`), path.posix.join(folder, name, '__init__.py')]).find((each) => project.files.has(each))
    }
    walk(file.tree.rootNode, (node) => {
      if (!/^import(_from)?_statement$/.test(node.type)) return
      const from = node.childForFieldName('module_name')?.text
      for (const each of node.childrenForFieldName('name')) {
        const name = each.childForFieldName('name')?.text ?? each.text
        const known = each.childForFieldName('alias')?.text ?? name
        const module = find(from === undefined ? name : /\.$/.test(from) ? from + name : `${from}.${name}`)
        const target = from === undefined || module ? module && `${module}:*` : find(from) && `${find(from)}:${name}`
        // What comes from outside hides a name of this file too.
        if (!known.includes('.')) imports.set(known, target || `outside:${name}`)
      }
      return false
    })
    return imports
  },
}

// Every name that a function declares, also in functions inside it: a link may be missing, but is never wrong.
function localsOf(top) {
  const locals = new Set()
  const shared = new Set()
  const declare = (node) => names(node).forEach((each) => locals.add(each.text))
  walk(top, (node) => {
    if (/^(assignment|augmented_assignment|for_statement|for_in_clause)$/.test(node.type)) declare(node.childForFieldName('left'))
    if (node.type === 'named_expression') declare(node.childForFieldName('name'))
    if (node.type === 'as_pattern_target') declare(node)
    if (node.type === 'global_statement') node.namedChildren.forEach((each) => shared.add(each.text))
    if (/^(lambda_)?parameters$/.test(node.type)) {
      for (const each of node.namedChildren) declare(each.type === 'identifier' ? each : (each.childForFieldName('name') ?? (each.type === 'typed_parameter' ? each.namedChildren[0] : each)))
    }
    if (/_definition$/.test(node.type) && node.id !== top.id && node.type !== 'decorated_definition') declare(node.childForFieldName('name'))
  })
  for (const name of shared) locals.delete(name)
  return locals
}
