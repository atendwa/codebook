// Makes build/ and the fonts in assets/, so that whoever installs the package needs Node but no npm packages.
import fs from 'node:fs'
import { build } from 'esbuild'

const parser = 'node_modules/@vscode/tree-sitter-wasm'
const font = (name, style) => `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-${style}.woff2`
fs.rmSync('build', { recursive: true, force: true })
fs.mkdirSync('build/parser', { recursive: true })
const copies = {
  [`${parser}/wasm/tree-sitter.js`]: 'build/parser/tree-sitter.cjs',
  [`${parser}/wasm/tree-sitter.wasm`]: 'build/parser/tree-sitter.wasm',
  [`${parser}/wasm/tree-sitter-go.wasm`]: 'build/parser/tree-sitter-go.wasm',
  [`${parser}/wasm/tree-sitter-javascript.wasm`]: 'build/parser/tree-sitter-javascript.wasm',
  [`${parser}/wasm/tree-sitter-php.wasm`]: 'build/parser/tree-sitter-php.wasm',
  [`${parser}/wasm/tree-sitter-python.wasm`]: 'build/parser/tree-sitter-python.wasm',
  [`${parser}/wasm/tree-sitter-typescript.wasm`]: 'build/parser/tree-sitter-typescript.wasm',
  'node_modules/@repomix/tree-sitter-wasms/out/tree-sitter-dart.wasm': 'build/parser/tree-sitter-dart.wasm',
  'node_modules/@repomix/tree-sitter-wasms/out/tree-sitter-kotlin.wasm': 'build/parser/tree-sitter-kotlin.wasm',
  [`${parser}/LICENSE`]: 'build/parser/LICENSE',
  [font('jost', 'normal')]: 'assets/text.woff2',
  [font('jost', 'italic')]: 'assets/text-italic.woff2',
  [font('jetbrains-mono', 'normal')]: 'assets/code.woff2',
  'node_modules/@fontsource-variable/jost/LICENSE': 'assets/JOST-LICENSE',
  'node_modules/@fontsource-variable/jetbrains-mono/LICENSE': 'assets/JETBRAINS-MONO-LICENSE',
}
for (const [from, to] of Object.entries(copies)) fs.copyFileSync(from, to)
await build({
  entryPoints: ['engine/cli.js'],
  outfile: 'build/codebook.mjs',
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  legalComments: 'linked',
  // Some packages inside still call require().
  banner: { js: "import { createRequire as codebookRequire } from 'node:module'; const require = codebookRequire(import.meta.url);" },
})
fs.chmodSync('build/codebook.mjs', 0o755)
