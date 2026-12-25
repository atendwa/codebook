// Dart and Kotlin. Both state most types, so a use is linked only when the code says what it belongs to: a link may be
// missing, but is never a guess. Types are kept as written and looked up when needed, when every file has been read.
import path from 'node:path'
import { walk } from './languages.js'

// ---- What the two share: names, types and members, by the key of a symbol.

function reader(file, project, lookup) {
  const uses = []
  const isClass = (key) => project.byKey.get(key)?.fields !== undefined
  // The class itself first, then what it extends.
  const climb = (key, find, depth = 0) => {
    const symbol = project.byKey.get(key)
    if (!symbol?.fields || depth > 8) return undefined
    const found = find(symbol)
    if (found !== undefined) return found
    for (const parent of symbol.extends) {
      const above = climb(typeNamed(parent, symbol.file, symbol.key), find, depth + 1)
      if (above !== undefined) return above
    }
    return undefined
  }
  const memberKey = (owner, name) => climb(owner, (symbol) => (project.byKey.has(`${symbol.key}.${name}`) ? `${symbol.key}.${name}` : undefined))
  const memberType = (owner, name, depth = 0) =>
    climb(owner, (symbol) => {
      if (isClass(`${symbol.key}.${name}`)) return `${symbol.key}.${name}`
      return symbol.fields.has(name) ? (typeNamed(symbol.fields.get(name), symbol.file, symbol.key, depth + 1) ?? null) : undefined
    }) ?? undefined
  // "Api", "Api.make" or "make", as written in a file, to the key of a class.
  function typeNamed(written, from, within, depth = 0) {
    if (!written || depth > 8) return undefined
    const [first, ...rest] = written.split('.')
    let type = typeOfKey(lookup(first, from, within), depth)
    for (const name of rest) type = type && memberType(type, name, depth)
    return type
  }
  const typeOfKey = (key, depth = 0) => {
    if (!key || isClass(key)) return key
    const symbol = project.byKey.get(key)
    return symbol && typeNamed(symbol.returns, symbol.file, undefined, depth + 1)
  }
  return {
    uses,
    typeNamed,
    use: (node, key) => key && project.byKey.has(key) && uses.push({ node, key }),
    member(node, owner) {
      if (!owner) return undefined
      this.use(node, memberKey(owner, node.text))
      return memberType(owner, node.text)
    },
    // A name on its own: something declared here, a member of the class around it, or a name that the file knows.
    name(node, locals, within) {
      const name = node.text
      if (locals.has(name)) return locals.get(name)
      for (const owner of within) {
        const key = memberKey(owner, name)
        const type = memberType(owner, name)
        this.use(node, key)
        if (key || type || climb(owner, (symbol) => symbol.fields.has(name) || undefined)) return type
      }
      const key = lookup(name, file)
      this.use(node, key)
      return typeOfKey(key)
    },
  }
}

const declareIn = (locals) => (name, type) => locals.set(name, locals.has(name) && locals.get(name) !== type ? undefined : type)

// ---- Dart

const child = (node, ...types) => node?.namedChildren.find((each) => types.includes(each.type))
const dartType = (node) => child(node, 'type_identifier')?.text

// The parser puts a method and its body, or a type and its name, side by side. Here they are one node again.
function dartMembers(parent) {
  const members = []
  let parts = []
  const close = () => {
    if (parts.length) members.push(parts.length === 1 ? parts[0] : joined(parts))
    parts = []
  }
  for (const node of parent.children) {
    if (/comment$/.test(node.type) || /^[{},]$/.test(node.type)) {
      if (!parts.length || node.type === '}') close()
      continue
    }
    if (node.type !== ';') parts.push(node)
    if (node.type === ';' || /^(function_body|enum_constant|type_alias|import_or_export|part_directive|part_of_directive|library_name)$|_(definition|declaration)$/.test(node.type)) close()
  }
  close()
  return members
}

const joined = (parts) => ({
  type: 'joined',
  isNamed: true,
  id: parts[0].id,
  children: parts,
  childCount: parts.length,
  namedChildren: parts.filter((part) => part.isNamed),
  startIndex: parts[0].startIndex,
  endIndex: parts.at(-1).endIndex,
  previousNamedSibling: parts[0].previousNamedSibling,
  childForFieldName: () => null,
  get text() {
    return parts.map((part) => part.text).join(' ')
  },
})

// What one member declares: [{ name, node of the name, type as written, kind }].
function dartDeclared(member) {
  const all = member.type === 'joined' ? member.namedChildren : [member]
  const body = child({ namedChildren: all }, 'function_body')
  const found = []
  for (const part of all) {
    if (part.type === 'enum_constant') found.push({ nameNode: part.childForFieldName('name'), kind: 'value' })
    walk(part, (node) => {
      if (/^(function_body|formal_parameter_list|initializers|arguments|annotation)$/.test(node.type)) return false
      if (/constructor_signature$/.test(node.type)) {
        const names = node.namedChildren.filter((each) => each.type === 'identifier')
        found.push({ nameNode: names.at(-1), name: names[1]?.text ?? 'new', type: names[0].text, kind: 'function' })
        return false
      }
      if (/^(function|getter|setter)_signature$/.test(node.type)) {
        found.push({ nameNode: node.childForFieldName('name'), type: dartType(node), kind: 'function' })
        return false
      }
      if (/^(initialized_identifier|static_final_declaration)$/.test(node.type)) {
        const around = node.parent.parent.type === 'declaration' ? node.parent.parent : { namedChildren: all }
        const isConstant = around.namedChildren.some((each) => each.type === 'const_builtin')
        found.push({ nameNode: node.namedChildren[0], type: dartType(around) ?? dartMade(node.namedChildren.slice(1)), kind: isConstant ? 'constant' : 'variable' })
        return false
      }
      return undefined
    })
  }
  return found.filter((each) => each.nameNode).map((each) => ({ name: each.nameNode.text, ...each, body }))
}

// "Api" for Api(), "Api.make" for Api.make().
function dartMade(value) {
  if (!/^[A-Z_]?\w*$/.test(value[0]?.text ?? ' ')) return undefined
  const names = value.slice(1).map((node) => node.text)
  return names.length <= 2 && names.every((text) => /^(\.\w+|\(.*\))$/s.test(text)) ? value[0].text + names.filter((text) => text.startsWith('.')).join('') : undefined
}

const dartTypes = /^(class_definition|mixin_declaration|enum_declaration|extension_declaration|extension_type_declaration|mixin_application_class)$/

export const dart = {
  grammar: 'dart',
  isTest: (file) => /(^|\/)(integration_test|test)\/|_test\.dart$/.test(file),

  symbols(file) {
    const symbols = []
    const add = (id, node, extra) => symbols.push({ id, key: `${file.name}:${id}`, node, isPrivate: /(^|\.)_/.test(id), ...extra })
    for (const node of dartMembers(file.tree.rootNode)) {
      if (dartTypes.test(node.type)) {
        const nameNode = node.childForFieldName('name') ?? child(node, 'identifier')
        if (!nameNode) continue
        const body = node.childForFieldName('body') ?? node.namedChildren.find((each) => /_body$/.test(each.type))
        const above = node.childForFieldName('superclass')
        const fields = new Map()
        const names = [above, child(above, 'mixins'), node.childForFieldName('interfaces')].flatMap((each) => each?.namedChildren.filter((one) => one.type === 'type_identifier').map((one) => one.text) ?? [])
        add(nameNode.text, node, { nameNode, body, fields, extends: names })
        // In a Flutter State<Home>, "widget" is the Home it belongs to.
        const shown = /State$/.test(names[0] ?? '') && child(child(above, 'type_arguments'), 'type_identifier')
        if (shown) fields.set('widget', shown.text)
        for (const member of body ? dartMembers(body) : []) {
          for (const each of dartDeclared(member)) {
            fields.set(each.name, each.kind === 'value' ? nameNode.text : each.type)
            if (each.kind !== 'variable') add(`${nameNode.text}.${each.name}`, member, { nameNode: each.nameNode, body: each.body })
          }
        }
        continue
      }
      if (node.type === 'type_alias') add(child(node, 'type_identifier').text, node, { nameNode: child(node, 'type_identifier') })
      else for (const each of dartDeclared(node)) add(each.name, node, { nameNode: each.nameNode, body: each.body, returns: each.type })
    }
    return symbols
  },

  // The files that a file imports, exports or shares its names with, when they are in this project.
  imports(file, project) {
    const found = []
    for (const node of file.tree.rootNode.namedChildren) {
      if (!/^(import_or_export|part_directive)$/.test(node.type)) continue
      const written = node.text.match(/['"]([^'"]+)['"]/)?.[1] ?? ''
      const target = written.startsWith('package:') ? dartPackage(written, project) : /^\w+:/.test(written) ? null : path.posix.join(file.folder, written)
      if (project.files.has(target)) found.push({ target, as: node.text.match(/\bas\s+(\w+)/)?.[1], isShared: /^(export|part)\b/.test(node.text) })
    }
    return found
  },

  uses(file, project) {
    const within = (name, target, seen = new Set()) => {
      if (seen.has(target)) return undefined
      seen.add(target)
      if (project.byKey.has(`${target}:${name}`)) return `${target}:${name}`
      return firstOf(project.files.get(target)?.imports ?? [], (each) => each.isShared && within(name, each.target, seen))
    }
    const lookup = (name, from) => within(name, from.name) ?? firstOf(from.imports ?? [], (each) => !each.as && !name.startsWith('_') && within(name, each.target))
    const read = reader(file, project, lookup)
    const prefixes = new Map(file.imports.filter((each) => each.as).map((each) => [each.as, each.target]))

    const scan = (top, owner) => {
      const owners = owner ? [owner] : []
      const locals = new Map()
      const declare = declareIn(locals)

      // Goes through the children in order, and knows the type of what stands before a dot.
      const visit = (node) => {
        let type
        let prefix
        let isAfterDot = false
        const nodes = node.children
        for (const [index, each] of nodes.entries()) {
          if (!each.isNamed) {
            isAfterDot = each.type === '.' || each.type === '?.'
            if (!isAfterDot && each.type !== '!') type = undefined
            continue
          }
          const wasAfterDot = isAfterDot
          isAfterDot = false
          const access = (name) => {
            if (prefix) {
              const key = within(name.text, prefix)
              read.use(name, key)
              prefix = undefined
              return read.typeNamed(key?.split(':')[1], project.files.get(key?.split(':')[0]) ?? file)
            }
            return read.member(name, type)
          }
          if (each.type === 'this') type = owner
          else if (each.type === 'identifier' || each.type === 'identifier_dollar_escaped') {
            if (wasAfterDot) type = access(each)
            else if (isDartName(node, each, index)) type = undefined
            else if (node.type === 'field_initializer' || node.type === 'constructor_param') type = read.member(each, owner)
            else if (!locals.has(each.text) && prefixes.has(each.text)) prefix = prefixes.get(each.text)
            else type = read.name(each, locals, owners)
          } else if (each.type === 'type_identifier') {
            const before = !wasAfterDot && prefixes.get(each.text)
            if (before) prefix = before
            else if (prefix) type = access(each)
            else {
              const key = lookup(each.text, file)
              read.use(each, key)
              type = key
            }
          } else if (/selector$/.test(each.type)) {
            const inside = each.type === 'selector' ? each.namedChildren[0] : each
            const name = /assignable_selector$/.test(inside?.type ?? '') && child(inside, 'identifier')
            if (name) type = access(name)
            else if (inside) {
              visit(each)
              if (inside.type !== 'argument_part') type = undefined
            }
          } else if (each.type === 'cascade_section') {
            const name = child(child(each, 'cascade_selector'), 'identifier')
            if (name) read.member(name, type)
            for (const part of each.namedChildren) if (part.type !== 'cascade_selector') visit(part)
          } else if (each.type !== 'label') {
            const found = visit(each)
            type = each.type === 'parenthesized_expression' ? found : undefined
          }
        }
        return type
      }

      const parts = top.type === 'joined' ? top.children : [top]
      // Names first: one scope for the whole member.
      for (const part of parts) {
        walk(part, (node) => {
          if (node.type === 'formal_parameter' && !child(node, 'constructor_param', 'super_formal_parameter')) {
            const name = node.childForFieldName('name') ?? node.namedChildren.findLast((each) => each.type === 'identifier')
            if (name) declare(name.text, read.typeNamed(dartType(node), file, owner))
          }
          if (/^(initialized_variable_definition|for_loop_parts)$/.test(node.type)) {
            const name = node.childForFieldName('name')
            const made = node.type === 'initialized_variable_definition' && dartMade(node.childrenForFieldName('value').filter((each) => each.isNamed))
            if (name) declare(name.text, read.typeNamed(dartType(node) || made, file, owner))
          }
          if (/^(initialized_identifier|catch_parameters|variable_pattern|constant_pattern)$/.test(node.type) && part.type === 'function_body') for (const each of node.namedChildren.slice(0, node.type === 'catch_parameters' ? 2 : 1)) if (each.type === 'identifier') declare(each.text)
          if (node.type === 'local_function_declaration') walk(node, (each) => (each.type === 'function_signature' ? (declare(each.childForFieldName('name').text), false) : each.type !== 'function_body'))
        })
      }
      visit({ type: top.type, children: parts })
    }

    for (const node of dartMembers(file.tree.rootNode)) {
      if (/^(import_or_export|part)/.test(node.type)) continue
      const body = dartTypes.test(node.type) && (node.childForFieldName('body') ?? node.namedChildren.find((each) => /_body$/.test(each.type)))
      if (!body) {
        scan(node)
        continue
      }
      const owner = `${file.name}:${(node.childForFieldName('name') ?? child(node, 'identifier'))?.text}`
      scan({ type: 'joined', children: node.children.filter((each) => each.id !== body.id && each.type !== 'identifier') }, owner)
      for (const member of dartMembers(body)) scan(member, owner)
    }
    return read.uses
  },
}

const firstOf = (list, find) => {
  for (const each of list) {
    const found = find(each)
    if (found) return found
  }
  return undefined
}

// The name that something declares, which is not a use of it.
function isDartName(parent, node, index) {
  if (/_signature$|^(initialized_identifier|static_final_declaration)$/.test(parent.type)) return /_signature$/.test(parent.type) || parent.children.findIndex((each) => each.isNamed) === index
  if (/^(enum_constant|formal_parameter|super_formal_parameter|catch_parameters|variable_pattern|label)$/.test(parent.type)) return parent.type !== 'enum_constant' || index === 0
  return /^(initialized_variable_definition|for_loop_parts)$/.test(parent.type) && parent.childForFieldName('name')?.id === node.id
}

// package:name/x.dart is lib/x.dart beside the pubspec.yaml with that name.
function dartPackage(written, project) {
  project.dartPackages ??= new Map(
    [...project.files.values()].filter((file) => /(^|\/)pubspec\.yaml$/.test(file.name)).map((file) => [file.text.match(/^name:\s*(\S+)/m)?.[1], file.folder]),
  )
  const [, name, rest] = written.match(/^package:([^/]+)\/(.*)$/) ?? []
  return project.dartPackages.has(name) ? path.posix.join(project.dartPackages.get(name), 'lib', rest) : null
}

// ---- Kotlin

const kotlinTypes = /^(class_declaration|object_declaration)$/
const kotlinType = (node) => {
  const type = child(node, 'user_type', 'nullable_type')
  const named = type?.type === 'nullable_type' ? child(type, 'user_type') : type
  return named?.namedChildren.filter((each) => each.type === 'identifier').map((each) => each.text).join('.')
}
const kotlinName = (node) => node.childForFieldName('name') ?? child(node, 'identifier')
const kotlinBody = (node) => child(node, 'class_body', 'enum_class_body', 'function_body')

// "Session" for Session(1), "Store.open" for Store.open().
const kotlinMade = (node) => {
  const value = node.namedChildren.at(-1)
  const called = value?.type === 'call_expression' ? value.namedChildren[0].text : ''
  return /^\w+(\.\w+)?$/.test(called) ? called : undefined
}

// The type after the parameters of a function: one before its name is what it extends.
const kotlinReturns = (node) => {
  const after = node.namedChildren.slice(node.namedChildren.findIndex((each) => each.type === 'function_value_parameters') + 1)
  return kotlinType({ namedChildren: after }) || undefined
}

export const kotlin = {
  grammar: 'kotlin',
  isTest: (file) => /\/src\/(test|androidTest)\//.test(file),

  // The parser stops at two things that are fine: "private set" on the line of its property, and "open" as an ordinary name.
  // It gets a text of the same length without them. Every name and place is still taken from the real one.
  forParser: (text) =>
    text
      .replace(/;(?=[ \t]*(private|protected|internal) set\b)/g, ' ')
      .replace(/\bopen\b(?!\s+(public|protected|internal|class|fun|val|var|override|lateinit|suspend|operator|inner|data|abstract)\b)/g, 'opem'),

  prepare(file) {
    file.package = file.text.match(/^\s*package\s+([\w.]+)/m)?.[1] ?? ''
  },

  imports(file) {
    const names = new Map()
    const all = []
    for (const [, target, star, as] of file.text.matchAll(/^import\s+([\w.]+?)(\.\*)?(?:\s+as\s+(\w+))?\s*$/gm)) {
      if (star) all.push(target)
      else names.set(as ?? target.split('.').at(-1), target)
    }
    return { names, all }
  },

  symbols(file) {
    const symbols = []
    const top = file.package ? `${file.package}.` : ''
    const add = (id, node, extra) => symbols.push({ id, key: top + id, node, body: kotlinBody(node), isPrivate: /\bprivate\b/.test(child(node, 'modifiers')?.text ?? ''), ...extra })
    const read = (nodes, owner, fields) => {
      const prefix = owner ? `${owner}.` : ''
      for (const node of nodes) {
        const nameNode = kotlinName(node)
        if (kotlinTypes.test(node.type) && nameNode) {
          const own = new Map()
          const id = prefix + nameNode.text
          for (const each of child(child(node, 'primary_constructor'), 'class_parameters')?.namedChildren ?? []) if (/\b(val|var)\s/.test(each.text)) own.set(kotlinName(each).text, kotlinType(each))
          const above = (child(node, 'delegation_specifiers')?.namedChildren ?? []).map((each) => kotlinType(child(each, 'constructor_invocation') ?? each)).filter(Boolean)
          add(id, node, { nameNode, fields: own, extends: above })
          fields?.set(nameNode.text, nameNode.text)
          read(kotlinBody(node)?.namedChildren ?? [], id, own)
        }
        // What is in a companion is written as if it were in the class.
        if (node.type === 'companion_object') read(kotlinBody(node)?.namedChildren ?? [], owner, fields)
        if (node.type === 'enum_entry') {
          fields?.set(nameNode.text, owner.split('.').at(-1))
          add(prefix + nameNode.text, node, { nameNode })
        }
        if (node.type === 'function_declaration' && nameNode) {
          fields?.set(nameNode.text, kotlinReturns(node))
          add(prefix + nameNode.text, node, { nameNode, returns: kotlinReturns(node) })
        }
        if (node.type === 'property_declaration') {
          const variable = child(node, 'variable_declaration')
          if (!variable) continue
          const name = kotlinName(variable)
          const type = kotlinType(variable) || kotlinMade(node)
          fields?.set(name.text, type)
          if (!owner || /\bconst\b/.test(child(node, 'modifiers')?.text ?? '')) add(prefix + name.text, node, { nameNode: name, returns: type })
        }
      }
    }
    read(file.tree.rootNode.namedChildren, '', null)
    return symbols
  },

  uses(file, project) {
    const lookup = (name, from, within) => {
      for (let around = within; around && around !== from.package; around = around.slice(0, Math.max(0, around.lastIndexOf('.')))) if (project.byKey.has(`${around}.${name}`)) return `${around}.${name}`
      const imported = from.imports.names.get(name)
      if (imported) return imported
      return [from.package, ...from.imports.all].map((each) => (each ? `${each}.${name}` : name)).find((key) => project.byKey.has(key))
    }
    const read = reader(file, project, lookup)

    const visit = (node, locals, owners) => {
      const inside = (each) => visit(each, locals, owners)
      if (/^(package_header|import)$/.test(node.type)) return undefined
      if (kotlinTypes.test(node.type) && kotlinName(node)) {
        const key = `${owners[0] ?? file.package}.${kotlinName(node).text}`.replace(/^\./, '')
        for (const each of node.namedChildren) if (each.type !== 'identifier') visit(each, new Map(), [key, ...owners])
        return undefined
      }
      // One scope for a whole function or property, with everything declared in it.
      if (/^(function_declaration|property_declaration|anonymous_initializer|secondary_constructor|getter|setter)$/.test(node.type) && !locals.isInside) {
        locals = new Map(locals)
        locals.isInside = true
        const declare = declareIn(locals)
        walk(node, (each) => {
          if (/^(parameter|variable_declaration)$/.test(each.type) && kotlinName(each) && each.parent.id !== node.id) {
            const made = each.parent.type === 'property_declaration' && kotlinMade(each.parent)
            declare(kotlinName(each).text, read.typeNamed(kotlinType(each) || made, file, owners[0]))
          }
          if (each.type === 'catch_block' && child(each, 'identifier')) declare(child(each, 'identifier').text)
          if (each.type === 'function_declaration' && each.id !== node.id && kotlinName(each)) declare(kotlinName(each).text)
        })
      }
      if (node.type === 'identifier') return read.name(node, locals, owners)
      if (node.type === 'this_expression') return node.namedChildCount ? undefined : owners[0]
      if (node.type === 'navigation_expression') {
        const [object, name] = node.namedChildren
        const type = visit(object, locals, owners)
        return name?.type === 'identifier' ? read.member(name, type) : undefined
      }
      if (node.type === 'call_expression') {
        const [called, ...rest] = node.namedChildren
        const type = visit(called, locals, owners)
        rest.forEach(inside)
        return type
      }
      if (node.type === 'user_type') {
        let type
        for (const each of node.namedChildren) {
          if (each.type !== 'identifier') inside(each)
          else if (type) type = read.member(each, type)
          else {
            const key = lookup(each.text, file, owners[0])
            read.use(each, key)
            type = key
          }
        }
        return type
      }
      const isDeclared = /^(function_declaration|variable_declaration|parameter|class_parameter|type_alias|enum_entry|catch_block|type_parameter)$/.test(node.type)
      let last
      node.children.forEach((each, index) => {
        if (!each.isNamed) return
        if (each.type === 'identifier' && (isDeclared || (node.type === 'value_argument' && node.children[index + 1]?.type === '='))) return
        last = inside(each)
      })
      return node.type === 'parenthesized_expression' ? last : undefined
    }
    for (const node of file.tree.rootNode.namedChildren) visit(node, new Map(), [])
    return read.uses
  },
}
