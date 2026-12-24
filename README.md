# gate-kit — six self-checks a repository runs on itself

<!-- visual:start -->
<p align="center">
  <img src="assets/readme/card.svg" alt="gate-kit: Offline-first, open source - no account, no telemetry." width="100%">
</p>
<!-- visual:end -->

<p>
<img alt="tests: 76 passing" src="docs/assets/badge-tests.svg">
<img alt="licence: PolyForm NC 1.0.0" src="docs/assets/badge-licence.svg">
<img alt="offline: no network" src="docs/assets/badge-offline.svg">
<img alt="deps: 0 runtime" src="docs/assets/badge-deps.svg">
</p>

Five small checks that each answer one question about a repository and exit non-zero when the
answer is wrong. Each exists because a claim nothing else checked had gone stale: a link to a deleted
file, a `VERSION` no changelog agreed with, a README count describing a suite from three commits ago.
Measured 2026-12-14: `tools/manifest.py` sits in 73 repositories in 6 builds, `check-links.mjs` in 13
in 7, `check-meta.mjs` in 9 in one — copies, diverging, of five files that should be one.

## Use it

```sh
node gate-kit.js links meta claims docs assets
node gate-kit.js meta --warn           # report only, always exit 0
node gate-kit.js links --ignore docs/build/
node gate-kit.js claims --runner "node test-node.js"
```

Exit codes: `0` clean (or `--warn`), `3` a claim is wrong, `4` usage error.

## API

| Call | What it does |
|---|---|
| `G.links({ root, pages, ignore })` | every local `href`/`src` resolves; no `src` loads off-origin |
| `G.meta({ root })` | `VERSION` vs the newest `CHANGELOG.md` heading vs `package.json`; the licence `README.md` names vs `LICENSE` |
| `G.claims({ root, runner })` | the "N passed" a README states is the number the suite printed; when the runner itself is not installed the result says so — the environment, not the repository — and does not compare the count |
| `G.docs({ root, src })` | every module-level export carries a JSDoc block |
| `G.live({ url, expect, fetch })` | the published page still shows every figure the repository declares; a figure that cannot be read is a failure, never a match |
| `G.assets({ root, allow })` | every binary asset is declared in `ASSETS.json` with a source and an allow-listed licence |

## Adopting one check at a time

Every gate can be run alone, and `--warn` exists for a repository with a known drift: adopt the
measurement before the rule, fix the drift, then remove `--warn` in the commit that makes it pass.
A `--warn` that is never removed is a permanent exemption, not a check.

## Tests

`node test-node.js` — 76 assertions. Every gate is run against a small repository built on disk, first correct, then with one defect planted, because a gate that never fails is a gate that checks nothing. No install, no browser.

## Licence

PolyForm Noncommercial 1.0.0. The full text, with the Required Notice line, is in [`LICENSE`](LICENSE).
Commercial use needs a separate licence: ask.

## Security and privacy

[`SECURITY.md`](SECURITY.md) says how to report a vulnerability privately. [`PRIVACY.md`](PRIVACY.md)
says what the library collects: nothing, and it makes no network request.

## Files

```
gate-kit.js        the whole kit — one file, zero runtime dependencies
test-node.js    this repository's suite
test-kit.js     the runner the suite reports into, vendored from drsamonline/test-kit at v1.0.0
docs/           the landing page and the badges
VERSION         the version this file describes
```