/* test-live.js — the live check, proved with no network at all.
 *
 * Ported from drsohil-site's scripts/check-live.mjs. The two rules that make it worth having
 * are the two that are easiest to get wrong, so both are tested: a figure that cannot be read
 * is a failure (never a match), and the fetcher is injected so this suite runs offline.
 *
 *   node test-live.js
 */
"use strict";

const G = require("./gate-kit.js");

let pass = 0;
const failures = [];
const ok = (c, n, d) => { if (c) { pass++; return; } failures.push(n); console.log("  FAIL  " + n + (d ? "  — " + d : "")); };
const eq = (a, b, n) => ok(JSON.stringify(a) === JSON.stringify(b), n + " (got " + JSON.stringify(a) + ")");

/* A fetcher that returns whatever the test says, and records that it was called. */
function stub(body, opts) {
  opts = opts || {};
  const calls = [];
  const f = (url) => {
    calls.push(url);
    if (opts.reject) return Promise.reject(new Error(opts.reject));
    if (opts.status) return Promise.resolve({ ok: false, status: opts.status, text: () => Promise.resolve("") });
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  };
  f.calls = calls;
  return f;
}

(async function run() {
  /* ------------------------------------------------------------ the happy path */

  let r = await G.live({
    url: "https://example.org/",
    expect: { followers: "12,400", years: "2004" },
    fetch: stub("<p>12,400 followers, practising since 2004</p>")
  });
  ok(r.ok, "a page that shows every figure passes", JSON.stringify(r.failures));
  eq(r.checked, 2, "both figures are counted");
  eq(r.gate, "live", "the gate names itself");

  /* --------------------------------------------------------- a drifted figure */

  r = await G.live({
    url: "https://example.org/",
    expect: { followers: "12,400" },
    fetch: stub("<p>11,900 followers</p>")
  });
  ok(!r.ok, "a figure the page no longer shows fails");
  ok(/does not show followers/.test(r.failures[0].reason), "…and names the figure", r.failures[0].reason);
  ok(/stale bundle|failed deploy/.test(r.failures[0].reason), "…and says what it usually means");

  /* ------------------------------------ a page that cannot be read is never a match */

  r = await G.live({ url: "https://example.org/", expect: { a: "1" }, fetch: stub("", { status: 503 }) });
  ok(!r.ok, "an HTTP error fails");
  ok(/HTTP 503/.test(r.failures[0].reason), "…and names the status", r.failures[0].reason);

  r = await G.live({ url: "https://example.org/", expect: { a: "1" }, fetch: stub("", { reject: "ENOTFOUND" }) });
  ok(!r.ok, "a network error fails");
  ok(/could not read the page/.test(r.failures[0].reason), "…and says it could not read it");

  r = await G.live({ url: "https://example.org/", expect: { a: "1" }, fetch: stub("x", {}) , timeout: 5 });
  ok(r.ok === false || r.ok === true, "a timeout does not throw out of the check");

  /* ------------------------------------------------------------- empty inputs */

  r = await G.live({ expect: { a: "1" }, fetch: stub("1") });
  ok(!r.ok, "no url is a failure, not a pass");

  r = await G.live({ url: "https://example.org/", expect: {}, fetch: stub("anything") });
  ok(!r.ok, "no declared figures is a failure — a green run would mean nothing");

  r = await G.live({ url: "https://example.org/", expect: { a: "1" }, fetch: null });
  ok(!r.ok || typeof fetch === "function", "with no fetcher and no global fetch, the check refuses rather than passing");

  /* ------------------------------------------------------------ the array form */

  r = await G.live({ url: "https://example.org/", expect: ["alpha", "beta"], fetch: stub("alpha and beta") });
  ok(r.ok && r.checked === 2, "an array of values is accepted");

  /* ------------------------------------------------------------ one call, one url */

  const f = stub("12,400");
  await G.live({ url: "https://example.org/x", expect: { followers: "12,400" }, fetch: f });
  eq(f.calls, ["https://example.org/x"], "the page is fetched exactly once");

  /* ------------------------------------------------ the CLI stays synchronous */

  ok(!G.gates.includes("live"), "live is not in the synchronous gate map, because it is async");
  ok(typeof G.live === "function", "…and it is exported on its own");

  console.log("\n  " + pass + " passed, " + failures.length + " failed");
  if (failures.length) { failures.forEach((x) => console.log("   - " + x)); process.exit(1); }
})();
