// What counts as a symbol and as a use of one, for each language. A symbol has a `key`, unique in the project, and an
// `id` that a chapter writes after the #. A use has either a `key` (certain) or a `method` name (a guess: "possibly").
import path from 'node:path'
import { dart, kotlin } from './mobile.js'
import { python } from './python.js'

export const walk = (node, visit) => {
  if (visit(node) === false) return
  for (const child of node.children) walk(child, visit)
}

const go = {
  grammar: 'go',
  isTest: (file) => file.endsWith('_test.go'),

  symbols(file) {
    const symbols = []
    const add = (id, node, extra = {}) => symbols.push({ id, key: `${file.folder}:${id}`, node, ...extra })
    for (const node of file.tree.rootNode.namedChildren) {
      const name = node.childForFieldName('name')?.text
      if (node.type === 'function_declaration') add(name, node)
      if (node.type === 'method_declaration') {
        const type = goReceiver(node)?.type
        add(`${type}.${name}`, node, { method: name, isPrivate: !/^\p{Lu}/u.test(name) })
      }
      if (node.type === 'type_declaration') {
        const specs = node.namedChildren.filter((child) => child.type !== 'comment')
        for (const spec of specs) {
          add(spec.childForFieldName('name').text, specs.length > 1 ? spec : node, { fields: goFields(spec, file) })
        }
      }
      if (node.type === 'const_declaration' || node.type === 'var_declaration') {
        walk(node, (child) => {
          if (child.type !== 'const_spec' && child.type !== 'var_spec') return
          // A constant is shown with its whole group: iota makes no sense alone.
          for (const each of child.childrenForFieldName('name')) {
            if (each.type === 'identifier') add(each.text, child.type === 'var_spec' && node.namedChildCount > 1 ? child : node, { nameNode: each })
          }
          return false
        })
      }
    }
    return symbols
  },

  uses(file, project) {
    const uses = []
    for (const top of file.tree.rootNode.namedChildren) {
      if (top.type === 'import_declaration' || top.type === 'package_clause') continue
      const receiver = top.type === 'method_declaration' ? goReceiver(top) : null
      const locals = goLocals(top, file)
      const packageOf = (node) => (node.type === 'identifier' && !locals.has(node.text) ? file.imports.get(node.text) : undefined)

      const typeOf = (node) => {
        if (node?.type === 'identifier') return node.text === receiver?.name ? `${file.folder}:${receiver.type}` : locals.get(node.text)
        if (node?.type !== 'selector_expression') return undefined
        const owner = typeOf(node.childForFieldName('operand'))
        return project.byKey.get(owner)?.fields?.get(node.childForFieldName('field').text)
      }

      walk(top, (node) => {
        if (node.type === 'selector_expression') {
          const operand = node.childForFieldName('operand')
          const field = node.childForFieldName('field')
          const target = packageOf(operand)
          if (target !== undefined) {
            if (target) uses.push({ node: field, key: `${target}:${field.text}` })
            return
          }
          const owner = typeOf(operand)
          const isCall = node.parent.type === 'call_expression' && node.parent.childForFieldName('function').id === node.id
          if (owner && project.byKey.has(`${owner}.${field.text}`)) uses.push({ node: field, key: `${owner}.${field.text}` })
          else if (isCall && (!owner || project.byKey.has(owner))) uses.push({ node: field, method: field.text })
          return
        }
        if (node.type === 'qualified_type') {
          const target = file.imports.get(node.childForFieldName('package').text)
          if (target) uses.push({ node: node.childForFieldName('name'), key: `${target}:${node.childForFieldName('name').text}` })
          return false
        }
        if (node.type === 'type_identifier') uses.push({ node, key: `${file.folder}:${node.text}` })
        if (node.type === 'identifier' && !locals.has(node.text) && !isGoFieldName(node)) uses.push({ node, key: `${file.folder}:${node.text}` })
      })
    }
    return uses
  },

  // Package name -> folder in this project, or null when it comes from outside.
  imports(file, project) {
    const imports = new Map()
    walk(file.tree.rootNode, (node) => {
      if (node.type !== 'import_spec') return
      const target = node.childForFieldName('path').text.slice(1, -1)
      const base = path.posix.basename(target)
      const name = node.childForFieldName('name')?.text ?? (/^v\d+$/.test(base) ? path.posix.basename(path.posix.dirname(target)) : base)
      imports.set(name, project.goFolder(file, target))
      return false
    })
    return imports
  },
}

function goReceiver(method) {
  const parameter = method.childForFieldName('receiver')?.namedChildren[0]
  const type = parameter?.childForFieldName('type')?.text.replace(/^\*/, '').replace(/\[.*$/, '')
  return type && { type, name: parameter.childForFieldName('name')?.text }
}

function goType(node, file) {
  while (node?.type === 'pointer_type') node = node.namedChildren[0]
  if (node?.type === 'type_identifier') return `${file.folder}:${node.text}`
  if (node?.type !== 'qualified_type') return undefined
  const target = file.imports.get(node.childForFieldName('package').text)
  return target === null || target === undefined ? 'outside' : `${target}:${node.childForFieldName('name').text}`
}

function goFields(spec, file) {
  const fields = new Map()
  const list = spec.childForFieldName('type')?.type === 'struct_type' ? spec.childForFieldName('type').namedChildren[0] : null
  for (const field of list?.namedChildren ?? []) {
    if (field.type !== 'field_declaration') continue
    for (const name of field.childrenForFieldName('name')) fields.set(name.text, goType(field.childForFieldName('type'), file))
  }
  return fields
}

// Every name that a function declares, with its type when the source states it. One scope for the whole function: a name
// declared anywhere in it hides a package of the same name, so a link may be missing but is never wrong.
function goLocals(top, file) {
  const locals = new Map()
  const declare = (nodes, type) => nodes.forEach((node) => node.type === 'identifier' && locals.set(node.text, locals.has(node.text) ? undefined : goType(type, file)))
  if (top.type !== 'function_declaration' && top.type !== 'method_declaration') return locals
  walk(top, (node) => {
    if (/^(variadic_)?parameter_declaration$/.test(node.type)) declare(node.childrenForFieldName('name'), node.childForFieldName('type'))
    if (node.type === 'short_var_declaration' || node.type === 'range_clause') declare(node.childForFieldName('left')?.namedChildren ?? [])
    if (node.type === 'receive_statement') declare(node.childForFieldName('left')?.namedChildren ?? [])
    if (node.type === 'var_spec' || node.type === 'const_spec') declare(node.childrenForFieldName('name'), node.childForFieldName('type'))
    if (node.type === 'type_switch_statement') declare(node.childForFieldName('alias')?.namedChildren ?? [])
  })
  return locals
}

const isGoFieldName = (node) =>
  node.parent.type === 'literal_element' && node.parent.parent.type === 'keyed_element' && node.parent.parent.childForFieldName('key')?.id === node.parent.id

const phpDeclarations = new Set(['class_declaration', 'interface_declaration', 'trait_declaration', 'enum_declaration'])

const php = {
  grammar: 'php',
  isTest: (file) => /(^|\/)tests?\//.test(file),

  symbols(file) {
    const symbols = []
    walk(file.tree.rootNode, (node) => {
      const name = node.childForFieldName('name')
      if (phpDeclarations.has(node.type)) {
        const key = file.namespace + name.text
        symbols.push({ id: name.text, key, node, fields: phpFields(node, file), parents: phpParents(node, file) })
        for (const member of node.childForFieldName('body').namedChildren) {
          const memberName = member.childForFieldName('name')
          if (member.type === 'method_declaration') {
            const isPrivate = member.namedChildren.some((child) => child.type === 'visibility_modifier' && child.text === 'private')
            symbols.push({ id: `${name.text}.${memberName.text}`, key: `${key}.${memberName.text}`, node: member, method: memberName.text, isPrivate })
          }
          if (member.type === 'enum_case') symbols.push({ id: `${name.text}.${memberName.text}`, key: `${key}.${memberName.text}`, node: member })
          if (member.type === 'const_declaration') {
            for (const each of member.namedChildren.filter((child) => child.type === 'const_element')) {
              const constant = each.namedChildren[0]
              symbols.push({ id: `${name.text}.${constant.text}`, key: `${key}.${constant.text}`, node: member, nameNode: constant })
            }
          }
        }
        return false
      }
      if (node.type === 'function_definition') symbols.push({ id: name.text, key: file.namespace + name.text, node })
    })
    return symbols
  },

  uses(file, project) {
    const uses = []
    let current = null
    const visit = (node, types) => {
      if (phpDeclarations.has(node.type)) current = file.namespace + node.childForFieldName('name').text
      if (node.type === 'namespace_use_declaration' || node.type === 'namespace_definition') return
      if (node.type === 'method_declaration' || node.type === 'function_definition') types = phpParameters(node, file)

      const typeOf = (each) => {
        if (each.type === 'variable_name') return each.text === '$this' ? current : types.get(each.text)
        if (each.type !== 'member_access_expression' && each.type !== 'nullsafe_member_access_expression') return undefined
        return project.byKey.get(typeOf(each.childForFieldName('object')))?.fields?.get(each.childForFieldName('name').text)
      }

      const name = node.childForFieldName('name')
      if (node.type === 'member_call_expression' || node.type === 'nullsafe_member_call_expression') {
        const object = node.childForFieldName('object')
        const owner = typeOf(object)
        if (owner && project.byKey.has(`${owner}.${name.text}`)) uses.push({ node: name, key: `${owner}.${name.text}` })
        // The result of another call is nearly always a framework object, so nothing is guessed about it.
        else if (!owner && name.type === 'name' && /variable_name|member_access/.test(object.type)) uses.push({ node: name, method: name.text })
      }
      if (node.type === 'scoped_call_expression' || node.type === 'class_constant_access_expression') {
        const scope = node.childForFieldName('scope') ?? node.namedChildren[0]
        const member = name ?? node.namedChildren[1]
        const owner = /^(self|static)$/.test(scope.text) ? current : phpName(scope.text, file)
        if (member?.type === 'name') uses.push({ node: member, key: `${owner}.${member.text}` })
      }
      if ((node.type === 'name' && node.parent.type !== 'qualified_name' && node.parent.type !== 'variable_name' && node.parent.childForFieldName('name')?.id !== node.id) || node.type === 'qualified_name') {
        uses.push({ node, key: phpName(node.text, file) })
      }
      for (const child of node.children) visit(child, types)
    }
    visit(file.tree.rootNode, new Map())
    return uses
  },

  prepare(file) {
    file.namespace = ''
    file.aliases = new Map()
    walk(file.tree.rootNode, (node) => {
      if (node.type === 'namespace_definition') file.namespace = `${node.childForFieldName('name')?.text ?? ''}\\`
      if (node.type !== 'namespace_use_declaration') return node.type === 'program' || node.type === 'namespace_definition' || node.type === 'compound_statement'
      const prefix = node.namedChildren.find((child) => child.type === 'namespace_name')?.text
      walk(node, (child) => {
        if (child.type !== 'namespace_use_clause') return
        const target = [prefix, child.namedChildren[0].text].filter(Boolean).join('\\').replace(/^\\/, '')
        file.aliases.set(child.childForFieldName('alias')?.text ?? target.split('\\').at(-1), target)
        return false
      })
      return false
    })
  },
}

function phpName(text, file) {
  if (text.startsWith('\\')) return text.slice(1)
  const [first, ...rest] = text.split('\\')
  return file.aliases.has(first) ? [file.aliases.get(first), ...rest].join('\\') : file.namespace + text
}

const phpType = (node, file) => {
  const named = node?.type === 'named_type' ? node : node?.namedChildren.length === 1 ? node.namedChildren[0] : null
  if (named?.type === 'named_type') return phpName(named.text, file)
  return node ? 'outside' : undefined
}

// What a class extends and implements.
const phpParents = (declaration, file) =>
  declaration.namedChildren.filter((child) => child.type === 'base_clause' || child.type === 'class_interface_clause').flatMap((clause) => clause.namedChildren.map((child) => phpName(child.text, file)))

function phpParameters(method, file) {
  const types = new Map()
  for (const parameter of method.childForFieldName('parameters')?.namedChildren ?? []) {
    const name = parameter.childForFieldName('name')
    if (name) types.set(name.text, phpType(parameter.childForFieldName('type'), file))
  }
  return types
}

function phpFields(declaration, file) {
  const fields = new Map()
  for (const member of declaration.childForFieldName('body').namedChildren) {
    if (member.type === 'property_declaration') {
      for (const element of member.namedChildren.filter((child) => child.type === 'property_element')) {
        fields.set(element.namedChildren[0].text.slice(1), phpType(member.childForFieldName('type'), file))
      }
    }
    if (member.type === 'method_declaration' && member.childForFieldName('name').text === '__construct') {
      for (const parameter of member.childForFieldName('parameters').namedChildren) {
        if (parameter.type === 'property_promotion_parameter') fields.set(parameter.childForFieldName('name').text.slice(1), phpType(parameter.childForFieldName('type'), file))
      }
    }
  }
  return fields
}

const javascript = {
  grammar: 'javascript',
  isTest: (file) => /(^|\/)tests?\/|\.(test|spec)\.\w+$/.test(file),

  symbols(file) {
    const symbols = []
    const add = (id, node, nameNode, extra = {}) => symbols.push({ id, key: `${file.name}:${id}`, node, nameNode, ...extra })
    for (const { node, declaration } of jsStatements(file.tree.rootNode)) {
      const name = declaration.childForFieldName('name')
      if (/^(generator_)?function_declaration$/.test(declaration.type)) add(name.text, node, name)
      if (name && node.children.some((each) => each.type === 'default')) file.defaultName = name.text
      if (/^(interface|type_alias|enum)_declaration$/.test(declaration.type)) add(name.text, node, name)
      if (/^(abstract_)?class_declaration$/.test(declaration.type)) {
        const fields = new Map()
        add(name.text, node, name, { fields })
        for (const member of declaration.childForFieldName('body').namedChildren) {
          const memberName = member.childForFieldName('name')
          const returned = member.childForFieldName('return_type')?.namedChildren[0]
          if (returned?.type === 'type_identifier') fields.set(memberName.text, returned.text)
          if (member.type === 'public_field_definition') fields.set(memberName.text, tsType(member))
          // A parameter of the constructor with "private" or the like is a field too.
          if (memberName?.text === 'constructor') for (const each of member.childForFieldName('parameters').namedChildren) if (each.namedChildren[0]?.type === 'accessibility_modifier') fields.set(each.childForFieldName('pattern').text, tsType(each))
          if (member.type === 'method_definition') add(`${name.text}.${memberName.text}`, member, memberName, { method: memberName.text })
        }
      }
      if (!/^(lexical|variable)_declaration$/.test(declaration.type)) continue
      for (const each of declaration.namedChildren.filter((child) => child.type === 'variable_declarator')) {
        const variable = each.childForFieldName('name')
        if (variable.type !== 'identifier') continue
        add(variable.text, node, variable)
        const value = each.childForFieldName('value')
        for (const member of value?.type === 'object' ? value.namedChildren : []) {
          const memberName = member.childForFieldName(member.type === 'pair' ? 'key' : 'name')
          const isFunction = member.type === 'method_definition' || /function/.test(member.childForFieldName('value')?.type ?? '')
          if (isFunction && memberName?.type === 'property_identifier') add(`${variable.text}.${memberName.text}`, member, memberName)
        }
      }
    }
    return symbols
  },

  // Only names that the file declares or imports, and what follows "this". What another object is, the code does not say, so
  // nothing is guessed about it.
  uses(file, project) {
    const uses = []
    const keyOf = (name) => (file.imports.get(name) ?? `${file.name}:${name}`).replace(/^(.*):default$/, (key, target) => `${target}:${project.files.get(target)?.defaultName}`)
    for (const { node: top, declaration } of jsStatements(file.tree.rootNode)) {
      if (top.type === 'import_statement') continue
      const locals = jsLocals(declaration)
      const owner = /class_declaration$/.test(declaration.type) && keyOf(declaration.childForFieldName('name')?.text)
      // The class of a value, where the code states it: this.pos, new Pos(), what a method returns, a constant made with new.
      const made = new Map()
      const typeOf = (node) => {
        if (node?.type === 'this') return owner
        if (node?.type === 'identifier') return made.get(node.text) ?? (locals.has(node.text) || !project.byKey.get(keyOf(node.text))?.fields ? undefined : keyOf(node.text))
        if (node?.type === 'new_expression') return keyOf(node.childForFieldName('constructor').text)
        if (node?.type === 'call_expression') return typeOf(node.childForFieldName('function'))
        if (node?.type !== 'member_expression') return undefined
        const found = project.byKey.get(typeOf(node.childForFieldName('object')))
        const type = found?.fields?.get(node.childForFieldName('property').text)
        return type && (found.file === file ? keyOf(type) : (found.file.imports.get(type) ?? `${found.file.name}:${type}`))
      }
      walk(top, (node) => {
        if (node.type !== 'variable_declarator' || node.childForFieldName('value')?.type !== 'new_expression') return
        const name = node.childForFieldName('name').text
        made.set(name, made.has(name) || node.parent.children[0].type !== 'const' ? undefined : typeOf(node.childForFieldName('value')))
      })
      walk(top, (node) => {
        if (node.type === 'type_identifier') uses.push({ node, key: keyOf(node.text) })
        if (node.type === 'member_expression') {
          const [before, after] = [node.childForFieldName('object'), node.childForFieldName('property')]
          if (owner && before.type === 'this') uses.push({ node: after, key: `${owner}.${after.text}` })
          else if (typeOf(before)) uses.push({ node: after, key: `${typeOf(before)}.${after.text}` })
          const [object, member] = [node.childForFieldName('object'), node.childForFieldName('property')]
          if (object.type !== 'identifier' || locals.has(object.text)) return
          const key = keyOf(object.text)
          uses.push({ node: member, key: key.endsWith(':*') ? key.replace(/\*$/, member.text) : `${key}.${member.text}` })
        }
        if (/^(shorthand_property_)?identifier$/.test(node.type) && !locals.has(node.text)) uses.push({ node, key: keyOf(node.text) })
      })
    }
    return uses
  },

  // Name in this file -> the symbol it stands for, for files of this project.
  imports(file, project) {
    const imports = new Map()
    for (const node of file.tree.rootNode.namedChildren) {
      if (node.type !== 'import_statement') continue
      const target = jsFile(node.childForFieldName('source')?.text.slice(1, -1) ?? '', file, project)
      if (!target) continue
      walk(node, (each) => {
        if (each.type === 'import_clause' && each.namedChildren[0].type === 'identifier') imports.set(each.namedChildren[0].text, `${target}:default`)
        if (each.type === 'namespace_import') imports.set(each.namedChildren[0].text, `${target}:*`)
        if (each.type !== 'import_specifier') return
        const name = each.childForFieldName('name').text
        imports.set(each.childForFieldName('alias')?.text ?? name, `${target}:${name}`)
      })
    }
    return imports
  },
}

const tsType = (node) => node.childForFieldName('type')?.namedChildren.find((each) => each.type === 'type_identifier')?.text

// What an import names -> the file in this project. "#services/pos" is a short name from "imports" in package.json.
function jsFile(source, file, project) {
  let target = source.startsWith('.') ? path.posix.join(file.folder, source) : null
  if (source.startsWith('#')) {
    project.jsNames ??= Object.entries(JSON.parse(project.files.get('package.json')?.text ?? '{}').imports ?? {}).filter(([, to]) => typeof to === 'string')
    for (const [name, to] of project.jsNames) {
      const [start, end] = name.split('*')
      if (end === undefined ? source === name : source.startsWith(start)) target = path.posix.normalize(to.replace('*', source.slice(start.length)))
    }
  }
  return target && [target, `${target}.js`, `${target}.ts`, target.replace(/\.js$/, '.ts'), `${target}/index.ts`, `${target}/index.js`].find((name) => project.files.has(name))
}

// The statements at the top of a file, without their "export". A script that is one big function, called at once, counts as its inside.
function jsStatements(root) {
  return root.namedChildren.flatMap((node) => {
    if (node.type === 'export_statement') return [{ node, declaration: node.childForFieldName('declaration') ?? node }]
    if (node.type === 'expression_statement' && node.namedChildren[0]?.type === 'call_expression') {
      const called = node.namedChildren[0].childForFieldName('function')
      const body = called?.type === 'parenthesized_expression' ? called.namedChildren[0]?.childForFieldName('body') : null
      if (body?.type === 'statement_block') return jsStatements(body)
    }
    return [{ node, declaration: node }]
  })
}

// Every name that a statement declares inside itself. One scope for all of it: a link may be missing, but is never wrong.
function jsLocals(top) {
  const locals = new Set()
  const declare = (node) => {
    if (!node) return
    if (/^(identifier|shorthand_property_identifier_pattern)$/.test(node.type)) return void locals.add(node.text)
    if (node.type === 'pair_pattern') return declare(node.childForFieldName('value'))
    if (/^(required|optional)_parameter$/.test(node.type)) return declare(node.childForFieldName('pattern'))
    if (/assignment_pattern$/.test(node.type)) return declare(node.childForFieldName('left'))
    if (/pattern$|^formal_parameters$/.test(node.type)) node.namedChildren.forEach(declare)
  }
  const isVariable = /^(lexical|variable)_declaration$/.test(top.type)
  walk(top, (node) => {
    if (node.type === 'variable_declarator' && !(isVariable && node.parent.id === top.id)) declare(node.childForFieldName('name'))
    if (node.type === 'for_in_statement') declare(node.childForFieldName('left'))
    if (node.type === 'catch_clause') declare(node.childForFieldName('parameter'))
    if (/function|method_definition/.test(node.type)) {
      declare(node.childForFieldName('parameters') ?? node.childForFieldName('parameter'))
      if (node.id !== top.id) declare(node.childForFieldName('name'))
    }
  })
  return locals
}

export const languages = { '.go': go, '.php': php, '.js': javascript, '.mjs': javascript, '.ts': { ...javascript, grammar: 'typescript' }, '.dart': dart, '.kt': kotlin, '.py': python }
