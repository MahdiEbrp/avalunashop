#!/usr/bin/env node
/**
 * Runs the unit tests that can see the files you just changed.
 *
 * The full suite is 267 files and about eight minutes on a laptop. The same
 * feedback arrives in two seconds when only the touched files' neighbourhood
 * runs, and the difference is the whole reason a small edit felt like an hour:
 * the loop was "edit → full suite → wait → edit again" instead of
 * "edit → the four files that import this → edit again".
 *
 * "Neighbourhood" means: the test file `tests/unit/<path>.test.tsx` for a
 * source file, every test that imports the changed module directly by relative
 * or alias path, and — for a changed test file — that file. It is a heuristic,
 * not a proof: a change to a widely imported module pulls in many files, and a
 * change to something only reached through a component tree may pull in few.
 * That is what `npm run test:unit` is for, before a push.
 *
 * Usage:
 *   node scripts/test-changed.mjs              # against `git status`
 *   node scripts/test-changed.mjs --staged     # against the index
 *   node scripts/test-changed.mjs --base=main  # everything since a ref
 *   node scripts/test-changed.mjs --coverage   # collect coverage without a percentage gate
 *   node scripts/test-changed.mjs --print      # list the files, run nothing
 *   node scripts/test-changed.mjs --lint       # also eslint the changed files
 *   node scripts/test-changed.mjs --all        # lint + types + the tests above
 *
 * `--lint` is worth knowing about: `npm run lint` walks the whole repository
 * and needs a generated Prisma client to make sense of half of it, which is a
 * three-minute wait (and, without those generated types, two dozen errors that
 * are not really there). Linting only what changed is about a second and a half
 * and says the same thing about the same files.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const value = (name) => {
   const found = args.find((arg) => arg.startsWith(`${name}=`))
   return found ? found.slice(name.length + 1) : undefined
}

function git(...gitArgs) {
   return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' })
}

function changedFiles() {
   const base = value('--base')
   if (base) {
      return git('diff', '--name-only', '--diff-filter=ACMR', `${base}...HEAD`)
         .split('\n')
         .filter(Boolean)
   }

   const fromIndex = flag('--staged')
      ? git('diff', '--name-only', '--cached', '--diff-filter=ACMR')
      : git('diff', '--name-only', '--diff-filter=ACMR')

   const untracked = fromIndex.split('\n').length
      ? git('ls-files', '--others', '--exclude-standard')
      : ''

   return [...new Set([...fromIndex.split('\n'), ...untracked.split('\n')])].filter(
      Boolean
   )
}

/** `src/lib/x.ts` → `lib/x`, the stem test files are named after. */
function stem(file) {
   return file
      .replace(/^src\//, '')
      .replace(/^tests\/unit\//, '')
      .replace(/\.(ts|tsx)$/, '')
}

function testFilesFor(file) {
   const found = new Set()

   if (file.startsWith('tests/unit/') && /\.test\.tsx?$/.test(file)) {
      found.add(file)
      return found
   }

   if (!file.startsWith('src/')) return found

   const direct = `tests/unit/${stem(file)}.test.tsx`
   const directServer = `tests/unit/${stem(file)}.test.ts`
   for (const candidate of [direct, directServer]) {
      if (existsSync(candidate)) found.add(candidate)
   }

   /* A test that reaches the module through the alias or a relative path. The
      bare stem alone would match too much (`button` matches a hundred files),
      so the import specifier is what is searched for. */
   const alias = `@/${file.replace(/^src\//, '').replace(/\.(ts|tsx)$/, '')}`
   const relative = path
      .relative('tests/unit', file)
      .replace(/\.(ts|tsx)$/, '')

   const targets = [alias, `/${relative}`]

   let listing = ''
   try {
      /* `git grep` exits 1 when nothing matches, which is a normal answer. */
      listing = execFileSync(
         'git',
         ['grep', '-l', '-F', ...targets.map((target) => `-e${target}`), '--', 'tests/unit'],
         { cwd: root, encoding: 'utf8' }
      )
   } catch {
      listing = ''
   }

   for (const match of listing.split('\n')) {
      if (match && /\.test\.tsx?$/.test(match)) found.add(match)
   }

   return found
}

const files = changedFiles()
if (files.length === 0) {
   console.log('No changed files; nothing to run. Use `npm run test:unit` for the full suite.')
   process.exit(0)
}

const selected = new Set()
for (const file of files) {
   for (const testFile of testFilesFor(file)) selected.add(testFile)
}

const list = [...selected].sort()

if (list.length === 0) {
   console.log(
      `${files.length} changed file(s), but no unit test imports them.\n` +
         'Run `npm run test:unit` before pushing; this heuristic may miss indirect imports.'
   )
   process.exit(0)
}

console.log(`${files.length} changed file(s) → ${list.length} test file(s):`)
for (const file of list) console.log(`  ${file}`)

if (flag('--print')) process.exit(0)

function run(command, commandArgs) {
   const result = spawnSync(command, commandArgs, { cwd: root, stdio: 'inherit' })

   return result.status ?? 1
}

if (flag('--lint') || flag('--all')) {
   const lintable = files.filter((file) => /\.(ts|tsx|mjs)$/.test(file))
   if (lintable.length > 0) {
      console.log(`\n› eslint ${lintable.length} changed file(s)`)
      const status = run('node_modules/.bin/eslint', [
         '--max-warnings',
         '0',
         '--cache',
         '--cache-location',
         'node_modules/.cache/eslint/',
         ...lintable,
      ])
      if (status !== 0) process.exit(status)
   }
}

if (flag('--all')) {
   console.log('\n› typecheck (app)')
   const appTypes = run('node_modules/.bin/tsc', ['--noEmit'])
   if (appTypes !== 0) process.exit(appTypes)

   console.log('\n› typecheck (tests)')
   const testTypes = run('node_modules/.bin/tsc', ['-p', 'tsconfig.test.json', '--noEmit'])
   if (testTypes !== 0) process.exit(testTypes)
}

const vitest = ['node', 'node_modules/vitest/vitest.mjs', 'run', ...list]
if (flag('--coverage')) vitest.push('--coverage')

console.log('\n› vitest')
process.exit(run(vitest[0], vitest.slice(1)))
