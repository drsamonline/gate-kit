# Changelog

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
