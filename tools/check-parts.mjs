#!/usr/bin/env node
/**
 * Check part folders against the catalogue rules.
 *
 *   node tools/check-parts.mjs --root <repo checkout> --changed changed.txt --out result.json
 *   node tools/check-parts.mjs --root . --all
 *
 * The rules are Snakie's own (tools/part-checker.mjs, generated from
 * kevinmcaleer/Snakie). Everything in the checked folders is read as DATA:
 * YAML is parsed with aliases capped, files are measured and sniffed, nothing
 * is imported or run.
 *
 * Exit code 0 when every checked part passes, 1 otherwise. Whether the pull
 * request may be merged automatically is printed as a note, not a failure. --out writes a
 * JSON summary the trusted auto-merge job reads (as data, never as code).
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parse } from 'yaml'
import { aliasClashes, checkCataloguePart, singlePartChange } from './part-checker.mjs'

const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const root = resolve(opt('--root') ?? '.')
const out = opt('--out')
const all = args.includes('--all')
const openLimit = Number(opt('--open-by-author') ?? 0)
const MAX_OPEN = 3

function readHead(path, n = 16) {
  const fd = openSync(path, 'r')
  const buf = Buffer.alloc(n)
  const got = readSync(fd, buf, 0, n, 0)
  closeSync(fd)
  return new Uint8Array(buf.subarray(0, got))
}

function listFiles(dir, rel = '') {
  const files = []
  for (const name of readdirSync(join(dir, rel))) {
    const r = rel ? `${rel}/${name}` : name
    const st = statSync(join(dir, r), { throwIfNoEntry: false })
    if (!st) continue
    if (st.isSymbolicLink()) files.push({ path: r, size: 0, symlink: true })
    else if (st.isDirectory()) files.push(...listFiles(dir, r))
    else files.push({ path: r, size: st.size })
  }
  return files
}

function checkFolder(folder) {
  const dir = join(root, 'parts', folder)
  if (!existsSync(dir)) {
    return {
      folder,
      ok: false,
      problems: [{ code: 'removed', message: `This removes the part "${folder}". A maintainer will look at it.` }]
    }
  }
  const files = listFiles(dir).map((f) => {
    if (f.symlink) return { path: f.path, size: 0 }
    const full = join(dir, f.path)
    const isText = /\.svg$/i.test(f.path)
    return {
      path: f.path,
      size: f.size,
      head: readHead(full),
      text: isText && f.size <= 512 * 1024 ? readFileSync(full, 'utf8') : undefined
    }
  })
  const links = listFiles(dir).filter((f) => f.symlink).map((f) => f.path)
  let part
  const yml = join(dir, 'parts.yml')
  if (existsSync(yml) && statSync(yml).size <= 256 * 1024) {
    try {
      part = parse(readFileSync(yml, 'utf8'), { maxAliasCount: 20 })
    } catch {
      part = null
    }
  }
  const res = checkCataloguePart({ folder, files, part })
  for (const l of links) {
    res.problems.push({ code: 'file-name', file: l, message: `${l} is a link to another file. Put the real file in the folder instead.` })
    res.ok = false
  }
  return { folder, ...res }
}

let folders
let single = null
if (all) {
  folders = readdirSync(join(root, 'parts')).filter((d) => statSync(join(root, 'parts', d)).isDirectory())
} else {
  const changed = readFileSync(opt('--changed'), 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)
  single = singlePartChange(changed)
  folders = [...new Set(changed.map((p) => /^parts\/([^/]+)\//.exec(p)?.[1]).filter(Boolean))]
}

const results = folders.map(checkFolder)

// Aliases (#1446): an old name may not be another part's id or alias. Checked
// across the whole catalogue, but only problems naming a checked part count.
{
  const everyone = readdirSync(join(root, 'parts'))
    .filter((d) => existsSync(join(root, 'parts', d, 'parts.yml')))
    .map((id) => {
      try {
        const p = parse(readFileSync(join(root, 'parts', id, 'parts.yml'), 'utf8'), { maxAliasCount: 20 })
        return { id, aliases: p?.aliases }
      } catch {
        return { id }
      }
    })
  for (const clash of aliasClashes(everyone)) {
    const r = results.find((x) => clash.startsWith(`${x.folder}:`))
    if (!r) continue
    r.problems.push({ code: 'alias', file: 'parts.yml', message: clash })
    r.ok = false
  }
}
const general = []
if (single && !single.ok) {
  general.push(
    single.outside.length
      ? `This pull request changes files outside one part folder (${single.outside.slice(0, 5).join(', ')}), so a maintainer will review it by hand.`
      : 'This pull request changes more than one part. Send each part on its own so each can be checked and merged.'
  )
}
if (openLimit > MAX_OPEN) {
  general.push(`You have ${openLimit} parts waiting. Up to ${MAX_OPEN} can wait at once; the next one is checked when one of them is merged.`)
}
// Only problems IN a part fail the check. Whether the pull request can be
// merged automatically (one part folder, author's queue) is the merge job's
// call, which it re-derives from the API; here those are notes, so a
// maintainer's own pull request goes green when its parts are fine.
const ok = results.every((r) => r.ok)
const summary = { ok, single, folders: results, general }
if (out) writeFileSync(out, JSON.stringify(summary, null, 2))

for (const r of results) {
  console.log(`${r.ok ? '✓' : '✗'} ${r.folder}`)
  for (const p of r.problems) console.log(`    ${p.message}`)
}
for (const g of general) console.log(`• ${g}`)
console.log(ok ? `\nAll ${results.length} part(s) passed.` : '\nSome checks did not pass.')
process.exit(ok ? 0 : 1)
