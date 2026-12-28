#!/usr/bin/env node
/**
 * Regression checks for dependency pruning.
 *
 * Markdown is runtime data for some packages (for example a skill's
 * assets/computer-use.md), so the pruner must preserve runtime Markdown and
 * example(s)/ directories, while dropping test/ and .github/ whole.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = join(dirname(fileURLToPath(import.meta.url)), 'prune-node-modules.mjs')
const root = mkdtempSync(join(tmpdir(), 'dsh-prune-'))
const modules = join(root, 'node_modules')
const write = (relative, content) => {
  const path = join(modules, relative)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
  return path
}

try {
  // A skill package whose runtime reads Markdown below assets/.
  write('@scope/skill/package.json', JSON.stringify({ name: '@scope/skill', main: 'index.js' }))
  write('@scope/skill/index.js', 'export default 1\n')
  write('@scope/skill/tests/fixture.js', 'export default 1\n')
  write('@scope/skill/.github/ISSUE_TEMPLATE/bug.md', '# Bug\n')
  const kept = [
    write('@scope/skill/assets/computer-use.md', '# Computer use\n'),
    write('@scope/skill/README.md', '# Readme\n'),
    write('@scope/skill/README.en.md', '# Readme\n'),
    write('@scope/skill/LICENSE.md', 'MIT\n'),
    write('@scope/skill/docs/guide.markdown', '# Guide\n'),
    write('@scope/skill/docs/GUIDE.MD', '# Upper\n'),
    write('@scope/skill/examples/demo.md', '# Demo\n'),
    write('@scope/skill/examples/demo.json', '{"demo":true}\n'),
    write('@scope/skill/example/run.js', 'export default 1\n'),
    write('root-note.md', '# Root\n'),
  ]
  for (const path of kept) assert.equal(readFileSync(path, 'utf8').length > 0, true)
  const removedWhole = [
    join(modules, '@scope/skill/tests'),
    join(modules, '@scope/skill/.github'),
  ]

  // A normal package still loses its build-time files.
  write('prunable/package.json', JSON.stringify({ name: 'prunable', main: 'index.js' }))
  write('prunable/index.js', 'module.exports = 1\n')
  write('prunable/index.d.ts', 'export default 1\n')
  write('prunable/index.js.map', '{}\n')
  write('prunable/src/index.ts', 'export default 1\n')
  write('prunable/tsconfig.json', '{}\n')
  write('prunable/tests/fixture.js', 'module.exports = 1\n')
  const pruned = [
    join(modules, 'prunable/index.d.ts'),
    join(modules, 'prunable/index.js.map'),
    join(modules, 'prunable/src/index.ts'),
    join(modules, 'prunable/tsconfig.json'),
    join(modules, 'prunable/tests'),
  ]

  execFileSync(process.execPath, [script, `--root=${modules}`], { stdio: 'pipe' })

  for (const path of kept) assert.equal(existsSync(path), true, `Markdown was removed: ${path}`)
  for (const path of removedWhole) assert.equal(existsSync(path), false, `directory was kept: ${path}`)
  for (const path of pruned) assert.equal(existsSync(path), false, `build-time file was kept: ${path}`)
  assert.equal(existsSync(join(modules, 'prunable/index.js')), true, 'compiled runtime was removed')

  console.log('prune-node-modules: runtime Markdown and example(s) preserved; test/.github dropped')
} finally {
  rmSync(root, { recursive: true, force: true })
}
