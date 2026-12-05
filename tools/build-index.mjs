#!/usr/bin/env node
/**
 * Rebuild index.json from parts/, verified.yml and hidden.yml.
 *   node tools/build-index.mjs [--root .]
 * Writes index.json only when the parts in it changed (the build time alone
 * does not count), so the Action commits only real changes.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parse } from 'yaml'
import { aliasClashes, buildCatalogueIndex, idList, partHashText, readCredits } from './part-checker.mjs'

const i = process.argv.indexOf('--root')
const root = resolve(i >= 0 ? process.argv[i + 1] : '.')
const readList = (name) => {
  const p = join(root, name)
  return idList(existsSync(p) ? parse(readFileSync(p, 'utf8')) : [])
}
const list = (dir, rel = '') =>
  readdirSync(join(dir, rel)).flatMap((n) => {
    const r = rel ? `${rel}/${n}` : n
    return statSync(join(dir, r)).isDirectory() ? list(dir, r) : [r]
  })

const folders = readdirSync(join(root, 'parts'))
  .filter((d) => existsSync(join(root, 'parts', d, 'parts.yml')))
  .map((folder) => {
    let part = null
    try {
      part = parse(readFileSync(join(root, 'parts', folder, 'parts.yml'), 'utf8'), { maxAliasCount: 20 })
    } catch {
      /* a broken part still lists, by its folder name */
    }
    const files = list(join(root, 'parts', folder))
    // A fingerprint of the folder, so Snakie can tell when a part it ships has
    // been fixed here and fetch the new copy (Snakie's part-content-hash.ts).
    const sha = (b) => createHash('sha256').update(b).digest('hex')
    const hash = sha(
      partHashText(files.map((path) => ({ path, sha256: sha(readFileSync(join(root, 'parts', folder, path))) })))
    )
    // The last commit that changed the folder, so a project can pin exactly
    // this copy (#1448). Needs a full checkout (fetch-depth: 0).
    let commit, updated
    try {
      const out = execFileSync('git', ['-C', root, 'log', '-1', '--format=%H %cs', '--', `parts/${folder}`], { encoding: 'utf8' }).trim()
      if (out) [commit, updated] = out.split(' ')
    } catch {
      /* not a git checkout: leave them out */
    }
    return { folder, part, files, hash, commit, updated }
  })

const readYaml = (name) => {
  const p = join(root, name)
  return existsSync(p) ? parse(readFileSync(p, 'utf8')) : null
}
// Who added what (#1452) and how many published projects use each part.
const credits = readCredits(readYaml('credits.yml'))
const usagePath = join(root, 'usage.json')
const usage = existsSync(usagePath) ? JSON.parse(readFileSync(usagePath, 'utf8')) : {}
for (const clash of aliasClashes(folders.map((f) => ({ id: f.folder, aliases: f.part?.aliases })))) {
  console.log(`Alias clash: ${clash}`)
}

const index = buildCatalogueIndex(folders, readList('verified.yml'), readList('hidden.yml'), new Date().toISOString(), {
  credits,
  usage: usage && typeof usage === 'object' ? usage.parts ?? usage : {}
})
const outPath = join(root, 'index.json')
const old = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : null
if (old && JSON.stringify(old.parts) === JSON.stringify(index.parts)) {
  console.log(`index.json unchanged (${index.parts.length} parts)`)
} else {
  writeFileSync(outPath, JSON.stringify(index, null, 1) + '\n')
  console.log(`index.json written (${index.parts.length} parts)`)
}
