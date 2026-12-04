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
import { singlePartChange } from './part-checker.mjs'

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

const canMerge = CONCLUSION === 'success' && single.ok && added && waiting <= MAX_OPEN

if (canMerge) {
  try {
    api(`repos/${REPO}/pulls/${pr.number}/merge`, '-X', 'PUT', '-f', 'merge_method=squash', '-f', `sha=${HEAD_SHA}`,
      '-f', `commit_title=Add part ${single.folder} (#${pr.number})`)
    comment(`Your part **${single.folder}** passed every check and is now in the community catalogue. Thank you!`)
    console.log(`Merged #${pr.number} (${single.folder}).`)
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
