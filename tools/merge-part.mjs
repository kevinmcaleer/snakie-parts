#!/usr/bin/env node
/**
 * The trusted half of auto-merge, run by .github/workflows/merge-part.yml.
 *
 * Inputs come from the environment the workflow sets (REPO, HEAD_SHA,
 * CONCLUSION, GH_TOKEN) and from the GitHub API. check-result/result.json,
 * uploaded by the untrusted check, is used ONLY to quote messages back to the
 * contributor; no decision is taken from it.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { parse, stringify } from 'yaml'
import { addCredit, canApproveChange, classifyPartChange, readCredits, singlePartChange } from './part-checker.mjs'

const { REPO, HEAD_SHA, CONCLUSION } = process.env
const MAX_OPEN = 3
const MARK = '<!-- snakie-parts-check -->'

const api = (path, ...args) => {
  const out = execFileSync('gh', ['api', path, ...args], { encoding: 'utf8' })
  return out.trim() ? JSON.parse(out) : null
}
const pages = (path) => {
  const all = []
  for (let page = 1; page < 20; page++) {
    const sep = path.includes('?') ? '&' : '?'
    const got = api(`${path}${sep}per_page=100&page=${page}`)
    all.push(...got)
    if (got.length < 100) break
  }
  return all
}

// Plain text only: no mentions, no markup that could ping or hide things.
const plain = (s) =>
  String(s ?? '')
    .replace(/[<>`*_[\]|]/g, '')
    .replace(/@/g, '@​')
    .slice(0, 300)

const pr = pages(`repos/${REPO}/pulls?state=open`).find((p) => p.head.sha === HEAD_SHA)
if (!pr) {
  console.log('No open pull request has this commit as its head any more. Nothing to do.')
  process.exit(0)
}
const files = pages(`repos/${REPO}/pulls/${pr.number}/files`)
const single = singlePartChange(files.map((f) => f.filename))
const added = files.every((f) => f.status !== 'removed')
const waiting = pages(`repos/${REPO}/pulls?state=open`).filter((p) => p.user.login === pr.user.login).length

let result = null
try {
  if (existsSync('check-result/result.json')) result = JSON.parse(readFileSync('check-result/result.json', 'utf8'))
} catch {
  result = null
}

const comment = (body) => {
  // Replace our previous comment rather than stacking a new one per push.
  const mine = pages(`repos/${REPO}/issues/${pr.number}/comments`).find(
    (c) => c.user.type === 'Bot' && String(c.body).includes(MARK)
  )
  const text = `${MARK}\n${body}`
  if (mine) api(`repos/${REPO}/issues/comments/${mine.id}`, '-X', 'PATCH', '-f', `body=${text}`)
  else api(`repos/${REPO}/issues/${pr.number}/comments`, '-f', `body=${text}`)
}

/**
 * When a Snakie send merges, close the same person's OLDER pull requests that
 * sent the same thing for the same part (branches `snakie/<part>-<item>-…`):
 * the newer copy has just won, and the older one would only clash with it.
 * A different item (a model while a photo waits) is left alone.
 */
function closeReplaced(folder) {
  const ref = String(pr.head.ref)
  const prefix = `snakie/${folder}-`
  if (!ref.startsWith(prefix)) return
  const item = ref.slice(prefix.length).replace(/-[a-z0-9]+$/, '')
  if (!item) return
  for (const other of pages(`repos/${REPO}/pulls?state=open`)) {
    if (other.number >= pr.number || other.user.login !== pr.user.login) continue
    const oref = String(other.head.ref)
    if (!oref.startsWith(`${prefix}${item}-`) || oref.slice(`${prefix}${item}-`.length).includes('-')) continue
    try {
      api(`repos/${REPO}/issues/${other.number}/comments`, '-f',
        `body=${MARK}\nA newer copy of this was sent in #${pr.number} and is now in the catalogue, so this one is closed.`)
      api(`repos/${REPO}/pulls/${other.number}`, '-X', 'PATCH', '-f', 'state=closed')
      console.log(`Closed #${other.number}: replaced by #${pr.number}.`)
      if (other.head.repo?.full_name === REPO) {
        try {
          api(`repos/${REPO}/git/refs/heads/${other.head.ref}`, '-X', 'DELETE')
        } catch {}
      }
    } catch (err) {
      console.log(`Could not close #${other.number}: ${err.message}`)
    }
  }
}

// --- Additive or changing (#1451) -------------------------------------------
// Compare the catalogue's copy of the part with the pull request's, as parsed
// YAML read through the API (data only). Adding to a part merges; changing an
// existing pin, address, voltage or driver waits for the part's author or a
// maintainer to approve this commit.
const folderFiles = (ref) => {
  try {
    const list = api(`repos/${REPO}/contents/parts/${single.folder}?ref=${ref}`)
    return Array.isArray(list) ? list.filter((f) => f.type === 'file').map((f) => ({ path: f.name, sha: f.sha })) : []
  } catch {
    return null // not there: a new part
  }
}
const partYaml = (ref) => {
  try {
    const f = api(`repos/${REPO}/contents/parts/${single.folder}/parts.yml?ref=${ref}`)
    return parse(Buffer.from(f.content, 'base64').toString('utf8'), { maxAliasCount: 20 })
  } catch {
    return null
  }
}
const readCreditsFile = () => {
  try {
    const f = api(`repos/${REPO}/contents/credits.yml?ref=main`)
    return { sha: f.sha, credits: readCredits(parse(Buffer.from(f.content, 'base64').toString('utf8'))) }
  } catch {
    return { sha: null, credits: {} }
  }
}
let change = null
let creditsFile = { sha: null, credits: {} }
let approvedBy = null
if (single.ok && single.folder) {
  const before = folderFiles('main')
  change = classifyPartChange(before ? partYaml('main') : null, partYaml(HEAD_SHA), before ?? [], folderFiles(HEAD_SHA) ?? [])
  creditsFile = readCreditsFile()
  const credits = creditsFile.credits[single.folder]
  if (change.kind === 'changing') {
    if (canApproveChange(pr.user.login, credits)) approvedBy = pr.user.login
    else {
      const reviews = pages(`repos/${REPO}/pulls/${pr.number}/reviews`)
      const ok = reviews.find(
        (r) => r.state === 'APPROVED' && r.commit_id === HEAD_SHA && r.user && canApproveChange(r.user.login, credits)
      )
      if (ok) approvedBy = ok.user.login
    }
  }
}
const held = change?.kind === 'changing' && !approvedBy

/** Record the contributor in credits.yml on main (#1452). Best effort. */
function recordCredit() {
  if (!change || change.kind === 'none' || !single.folder) return
  try {
    const login = pr.user.login
    let name = login
    try {
      name = api(`users/${login}`)?.name || login
    } catch {}
    const fresh = readCreditsFile()
    const next = addCredit(fresh.credits, single.folder, { name: String(name).slice(0, 60), login }, change.added, {
      made: change.kind === 'new',
      date: new Date().toISOString().slice(0, 10),
      pr: pr.number
    })
    const body = '# Who added what to each part. Written by the merge job; to change or remove\n' +
      '# your credit name, report the part.\n' + stringify(next)
    const args = ['-X', 'PUT', '-f', `message=Credit ${login} for ${single.folder} (#${pr.number})`,
      '-f', `content=${Buffer.from(body).toString('base64')}`, '-f', 'branch=main']
    if (fresh.sha) args.push('-f', `sha=${fresh.sha}`)
    api(`repos/${REPO}/contents/credits.yml`, ...args)
    console.log(`Credited ${login}: ${change.added.join(', ')}.`)
  } catch (err) {
    console.log(`Could not record the credit: ${err.message}`)
  }
}

const canMerge = CONCLUSION === 'success' && single.ok && added && waiting <= MAX_OPEN && !held

if (canMerge) {
  try {
    api(`repos/${REPO}/pulls/${pr.number}/merge`, '-X', 'PUT', '-f', 'merge_method=squash', '-f', `sha=${HEAD_SHA}`,
      '-f', `commit_title=Add part ${single.folder} (#${pr.number})`)
    comment(
      approvedBy && approvedBy !== pr.user.login
        ? `Your change to **${single.folder}** was agreed and is now in the catalogue. Thank you!`
        : `Your part **${single.folder}** passed every check and is now in the community catalogue. Thank you!`
    )
    console.log(`Merged #${pr.number} (${single.folder}).`)
    recordCredit()
    closeReplaced(single.folder)
    // Tidy up a branch Snakie made in this repo (the maintainer's own sends
    // branch here instead of a fork). Fork branches are the contributor's.
    if (pr.head.repo?.full_name === REPO && String(pr.head.ref).startsWith('snakie/')) {
      try {
        api(`repos/${REPO}/git/refs/heads/${pr.head.ref}`, '-X', 'DELETE')
      } catch (err) {
        console.log(`Could not delete branch ${pr.head.ref}: ${err.message}`)
      }
    }
  } catch (err) {
    console.log(`Merge refused: ${err.message}`)
    comment(
      'Your part passed its checks, but another change to this part was added while it waited, so the two clash. ' +
        'Send it again from Snakie and it will go on top of the latest copy; a maintainer can also merge it by hand.'
    )
  }
  process.exit(0)
}

const lines = []
if (held) {
  for (const why of change.held) lines.push(plain(why))
  lines.push(
    "Because projects rely on it, the part's author or a maintainer checks it first. They can agree in Snakie, " +
      'or by approving this pull request; it merges as soon as they do.'
  )
}
if (!single.ok) {
  lines.push(
    single.outside.length
      ? 'This pull request changes files outside one part folder, so a maintainer will review it by hand.'
      : 'This pull request changes more than one part. Send each part on its own.'
  )
}
if (!added) lines.push('This pull request removes files, so a maintainer will review it by hand.')
if (waiting > MAX_OPEN) lines.push(`You have ${waiting} parts waiting; up to ${MAX_OPEN} can wait at once.`)
for (const f of result?.folders ?? []) {
  for (const p of f.problems ?? []) lines.push(`${plain(f.folder)}: ${plain(p.message)}`)
}
if (CONCLUSION !== 'success' && lines.length === 0) {
  lines.push('The check did not finish. Push again to re-run it, or ask a maintainer.')
}
// When the part itself passed and only the shape of the pull request (or the
// author's queue) holds it back, there is nothing for the contributor to fix.
const partProblems = (result?.folders ?? []).some((f) => (f.problems ?? []).length > 0)
const fixable = partProblems || CONCLUSION !== 'success'
comment(
  fixable
    ? ['Your part is not in the catalogue yet. Here is what to change:', '', ...lines.map((l) => `- ${l}`), '',
        'Fix these in Snakie and publish again: this pull request updates and is checked again.'].join('\n')
    : ['This is waiting for a maintainer:', '', ...lines.map((l) => `- ${l}`)].join('\n')
)
console.log(lines.join('\n'))
