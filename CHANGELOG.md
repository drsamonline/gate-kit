# Changelog
## 1.5.0 — 2026-12-24

### Fixed
- **A runner that is not installed is no longer reported as a claim about the repository.**
  `claims` runs the suite a README describes, and when the runner could not start it said the
  two things it says about a failing suite — "exited 1 — the suite the README describes does not
  pass" and "printed no \"N passed\" line" — and both were false: the suite never ran. Measured
  three times in one week: `python3 -m pytest tests -q` dying with `No module named pytest`
  (GENTOOL's gate-kit job, while four `test-pure` jobs on the same commit were green),
  `node test-node.js` printing `jsdom is not installed` on a kit whose own workflow installs it
  (test-kit, app-builder's `All kit tests`, 42 passed / 4 failed), and a runner name that is not
  on the PATH. The runner's own output is now read when it exits non-zero, and a message naming
  the missing thing — `No module named X`, `Cannot find module 'X'`, `X is not installed`,
  `X: command not found` — is reported as `the runner is not installed in this environment (…),
  so the README's count (…) could not be checked — this is the environment, not the repository`,
  with the count not compared at all. It is still a failure: an unchecked count is not a pass.
  A suite that passes is never second-guessed by its own note, and a suite that really fails
  still says so.

### Tests
- 12 new assertions, 64 → 76: a missing python module, a node suite whose jsdom is absent, a
  runner that is not on the PATH, a passing suite that merely mentions the words, and a suite
  that really fails and must still be reported as failing. Three mutations each red on its own
  case: the rule disabled, the rule read on a runner that exited 0, and the `is not installed`
  wording dropped.

## 1.4.0 — 2026-12-21

### Fixed
- **A code sample is not a resource the page loads.** `iamsingle-sfwa-directory` documents the
  anti-pattern it warns about — `&lt;script src="https://cdn.example.com/…"&gt;` inside a
  `<pre><code>` block — and the attribute reader took the escaped tag as a live one, so a page
  teaching people what not to do was reported as doing it. `<pre>` and `<code>` bodies are stripped
  before attributes are read, the same way script and style bodies already were: markup that is text
  is not markup.

### Tests
- Two new cases: an escaped code sample passes, and a real off-origin `src` on the same page is still
  caught. 62 assertions → 64.

## 1.3.0 — 2026-12-21

### Added
- **A repository may declare a bespoke licence in `GATE.json`.** Three repositories in the fleet carry
  grants no pattern list will hold — "Free to Use" (copyright retained, resale not) and "Personal Use
  Only" — and `meta` reported each as "no licence this gate recognises", which is true and useless.
  Guessing at such grants in prose would make the gate accept almost anything, so the repository
  declares the name and **the gate still checks the declaration against the README**: the agreement
  is what is checked, not the wording of a grant nobody has seen before.

### Tests
- Two new cases: a declared licence passes when the README names it, and fails when the README names
  another. 60 assertions → 62.

## 1.2.0 — 2026-12-21

### Fixed
- **`meta` knew every Creative Commons licence except the two that ask for least.** `licenceIn`
  recognised CC BY-NC-SA and CC BY-NC and returned "" for `CC0 1.0 Universal`, which is the licence
  the reference libraries in this fleet carry: `repertory-reader`'s LICENSE was reported as "no
  licence this gate recognises". This is the same defect as the proprietary and the
  free-for-personal-use grants it already knew — a check that only knows the licences it was written
  against. CC0, CC BY-SA and CC BY are recognised now, in the words a README uses rather than in
  SPDX form, because the check compares the licence name against the README and a repository writes
  "Creative Commons Attribution 4.0 International", never "CC-BY-4.0".

### Tests
- Two new cases: a CC0 licence is recognised, and a CC BY licence is not swallowed by the CC BY-NC
  branch. 58 assertions → 60.


## 1.1.0 — 2026-12-19

**A sixth check: the page still says what the repository says it says.**

- `G.live({ url, expect, fetch })` — reads a published page and asserts every figure the caller
  declares. A failed deploy leaves an old bundle online, so the live page can show an old number
  while the source is correct; this is the check that notices.
- Ported from `drsohil-site`'s `scripts/check-live.mjs`, which was written for one repository and
  is the same check every repository with a published page needs. Two rules came with it, because
  they are the whole value: **a figure that cannot be read is a failure, never a match** (silence
  would hide a broken page), and **the fetcher is injected**, so the suite runs with no network.
- Async, and therefore not in the synchronous `GATES` map: `run()` stays synchronous and `live` is
  exported on its own. A check that quietly made every caller async would be a worse trade.
- 18 assertions in `test-live.js`, all against a stub fetcher.

## 1.0.0 — 2026-12-16

- **First release.** The five self-checks a no-build repository runs on itself: links that resolve, a version its changelog agrees with, a README count that is true, documented exports, and declared assets.
- **Licence: PolyForm Noncommercial 1.0.0.** The canonical text with the Required Notice line, and
  the licence is named in the README and in every source header.
- **Zero runtime dependencies.** One file, no build step, no CDN.
- **Tests.** `node test-node.js`, no install required.
