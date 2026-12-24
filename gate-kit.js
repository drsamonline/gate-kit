/* gate-kit — the five self-checks a no-build repository runs on itself, in one
 * zero-dependency file. PolyForm Noncommercial 1.0.0. (c) 2026 Dr Sohil Momin.
 *
 *   links    every local href/src resolves, and no src loads off-origin
 *   meta     VERSION, CHANGELOG.md, package.json and README agree on the version and licence
 *   claims   the "N passed" a README states is the number the suite just printed
 *   docs     every module-level export carries a JSDoc block
 *   assets   every binary asset is declared in ASSETS.json with a source and a licence
 *
 * Each one exists because a claim nothing else checked had gone stale: a link to a
 * file that was deleted, a VERSION no changelog agreed with, a README count that
 * described a suite from three commits ago.
 *
 *   node gate-kit.js links meta claims docs assets [dir]
 *   node gate-kit.js meta --warn          # report, always exit 0
 *   node gate-kit.js links --ignore docs/build/
 *
 * Exit codes: 0 clean (or --warn), 3 a claim is wrong, 4 usage error.
 */
"use strict";
var fs = require("fs");
var path = require("path");
var cp = require("child_process");

var VERSION = "1.0.0";
var RC_CLEAN = 0, RC_FAIL = 3, RC_USAGE = 4;

var ASSET_EXT = [".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".bmp",
  ".woff", ".woff2", ".ttf", ".otf", ".eot", ".mp3", ".wav", ".ogg", ".m4a",
  ".mp4", ".webm", ".pdf", ".zip"];
var LICENCES = ["own", "public-domain", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0",
  "MIT", "Apache-2.0", "OFL-1.1", "PolyForm-Noncommercial-1.0.0", "BSD-3-Clause", "ISC",
  "PolyForm-Perimeter-1.0.1", "PolyForm-Small-Business-1.0.1", "PolyForm-Internal-Use-1.0.1",
  "Proprietary", "CC-BY-NC-SA-4.0", "CC-BY-NC-4.0",
  "Free for Personal and Single-Business Use", "All rights reserved"];

/* ---------------- shared ---------------- */

function walk(root, dir, filter, out) {
  out = out || [];
  var abs = path.join(root, dir);
  var entries;
  try { entries = fs.readdirSync(abs, { withFileTypes: true }); } catch (e) { return out; }
  entries.forEach(function (entry) {
    var rel = path.join(dir, entry.name).split(path.sep).join("/");
    /* A fixture directory is deliberately broken, and a test is not a page: neither
     * is part of what a repository publishes. */
    if (entry.name.charAt(0) === "." || entry.name === "node_modules" ||
        entry.name === "tests" || entry.name === "test" || entry.name === "fixtures") return;
    if (entry.isDirectory()) walk(root, rel, filter, out);
    else if (!filter || filter(rel)) out.push(rel);
  });
  return out;
}

function read(root, rel) {
  try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch (e) { return null; }
}

function result(name, failures, checked, extra) {
  var r = { gate: name, ok: failures.length === 0, failures: failures, checked: checked || 0 };
  if (extra) Object.keys(extra).forEach(function (k) { r[k] = extra[k]; });
  return r;
}

var SCHEME = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
var RESOURCE_OK = /^(?:data:|blob:|#)/i;

/* ---------------- links ---------------- */

function links(opts) {
  opts = opts || {};
  var root = path.resolve(opts.root || ".");
  /* A repository may declare what is not a page: a saved-pages corpus, a dev-doc set, a vendored
   * site. Without this the only options were a wrong global skip list or a failing check. */
  var declared = {};
  try { declared = JSON.parse(fs.readFileSync(path.join(root, "GATE.json"), "utf8")) || {}; } catch (e) { declared = {}; }
  var ignore = [].concat(opts.ignore || [], declared.ignore || []);
  var pages = opts.pages;
  if (!pages) {
    pages = [];
    /* Test fixtures are HTML and are not pages. A browser's own test corpus is thousands of
     * .html files whose "links" are the input to a tokenizer, and walking them turned a check
     * into a report on somebody's test data. */
    var SKIP = /^(?:tests?|fixtures?|node_modules|vendor|third_party|meta)\//i;
    ["docs", "."].forEach(function (dir) {
      walk(root, dir === "." ? "" : dir, function (rel) {
        return /\.html?$/i.test(rel) && !SKIP.test(rel) && rel.indexOf("/tests/") === -1 && rel.indexOf("/Tests/") === -1;
      }).forEach(function (rel) {
        if (pages.indexOf(rel) === -1) pages.push(rel);
      });
    });
  }
  var failures = [], checked = 0, skipped = 0;
  pages.forEach(function (rel) {
    if (ignore.some(function (prefix) { return rel.indexOf(prefix) === 0; })) { skipped++; return; }
    var html = read(root, rel);
    if (html === null) { failures.push({ page: rel, ref: "", reason: "missing page" }); return; }
    /* Script and style bodies are not markup. `src="slot"` inside a script is an assignment, and
     * reading it as an attribute made pico's app page look like it linked to a file called slot. */
    html = html.replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, "<script$1></script>")
               .replace(/<style\b([^>]*)>[\s\S]*?<\/style>/gi, "<style$1></style>")
               /* A code sample is not a resource the page loads. `iamsingle-sfwa-directory` shows the
                * anti-pattern it warns about — `&lt;script src="https://cdn.example.com/…"&gt;` inside a
                * `<pre><code>` block — and the attribute reader took the escaped tag as a live one, so a
                * page documenting what not to do was reported as doing it. The same shape as the
                * template placeholder and the script body above: markup that is text. */
               .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, "<pre></pre>")
               .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, "<code></code>");
    /* An attribute is preceded by whitespace or a tag bracket. `,src="rule"` inside a script is a
     * JavaScript assignment, and reading it as an attribute made pico's app page look like it
     * linked to a file called "rule". */
    var re = /(?:^|[\s"'<>])(src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, m;
    while ((m = re.exec(html))) {
      var isSrc = /^src/i.test(m[1]);
      var ref = (m[2] !== undefined ? m[2] : m[3]).trim();
      if (!ref || RESOURCE_OK.test(ref)) continue;
      /* A template's placeholder is not a link. KILN's templates carry
       * src="' + esc(href) + '", which is JavaScript inside an HTML template — the first version
       * of this check reported it as a file that does not exist. */
      if (/['"+$]|\{\{|\{%|%[a-z_.]+%/i.test(ref)) { skipped++; continue; }
      /* A scheme the application registers itself — `resource://icons/x.png` in a browser's own
       * about: pages — is internal, not off-origin. Only http(s) and protocol-relative URLs can
       * reach the network. */
      if (SCHEME.test(ref) && !/^(?:https?:|\/\/)/i.test(ref)) { skipped++; continue; }
      if (SCHEME.test(ref)) {
        /* A link out to the source repository is fine; a *resource* from another
         * origin is not — the app has to work with no network. */
        if (isSrc) failures.push({ page: rel, ref: ref, reason: "loads a resource off-origin" });
        continue;
      }
      /* A root-relative link (`/`, `/hub/`) is a path on the *site*, not beside the page, so it
       * cannot be resolved against the tree without knowing where the site is deployed. It is
       * skipped and counted rather than failed: on a project page `href="/"` is a deliberate link
       * to the account's hub, and the first version of this check called it a broken file. */
      if (ref.charAt(0) === "/" && ref.charAt(1) !== "/") { skipped++; continue; }
      var clean = ref.split("#")[0].split("?")[0];
      if (!clean) continue;
      checked++;
      var target = path.resolve(path.dirname(path.join(root, rel)), clean);
      var found = fs.existsSync(target) &&
        (fs.statSync(target).isFile() || fs.existsSync(path.join(target, "index.html")));
      if (!found) failures.push({ page: rel, ref: ref, reason: "does not resolve to a file" });
    }
  });
  return result("links", failures, checked, { pages: pages.length, skipped: skipped });
}

/* ---------------- meta ---------------- */

function licenceIn(text) {
  var t = String(text || "");
  if (/PolyForm\s+Noncommercial(?:\s+License)?\s+1\.0\.0/i.test(t)) return "PolyForm Noncommercial 1.0.0";
  /* The PolyForm family has more than one member, and a gate that knows only the one its author
   * used calls the others "no licence this gate recognises". */
  if (/PolyForm\s+Perimeter(?:\s+License)?\s+1\.0\.\d/i.test(t)) return "PolyForm Perimeter 1.0.1";
  if (/PolyForm\s+Small\s+Business(?:\s+License)?\s+1\.0\.\d/i.test(t)) return "PolyForm Small Business 1.0.1";
  if (/PolyForm\s+Internal\s+Use(?:\s+Only)?(?:\s+License)?\s+1\.0\.\d/i.test(t)) return "PolyForm Internal Use 1.0.1";
  if (/Apache License/i.test(t)) return "Apache-2.0";
  if (/\bMIT License\b/i.test(t)) return "MIT";
  if (/GNU AFFERO/i.test(t)) return "AGPL-3.0";
  if (/GNU GENERAL PUBLIC LICENSE\s+Version 3/i.test(t)) return "GPL-3.0";
  if (/GNU GENERAL PUBLIC LICENSE\s+Version 2/i.test(t)) return "GPL-2.0";
  if (/BSD 3-Clause|Redistribution and use in source and binary/i.test(t)) return "BSD-3-Clause";
  if (/ISC License/i.test(t)) return "ISC";
  /* A repository's own licence is a licence. forge ships a proprietary, dual-licensed
   * grant, and the gate called it "no licence this gate recognises" — a check that only
   * knows the licences it was written against. */
  if (/proprietary/i.test(t)) return "Proprietary";
  if (/all rights reserved/i.test(t)) return "All rights reserved";
  /* A grant written in the repository's own words, naming who may use it and for what, is a
   * licence. smartbill-app's says "Free for Personal and Single-Business Use" and the gate called
   * it "no licence this gate recognises" — a check that only knows named licences. */
  if (/free for personal and single-business use/i.test(t)) return "Free for Personal and Single-Business Use";
  /* CC BY-NC-SA is a licence too, and the games repository states it in prose. */
  if (/Creative Commons[\s\S]{0,80}Attribution-NonCommercial-ShareAlike/i.test(t)) return "CC-BY-NC-SA-4.0";
  if (/Creative Commons[\s\S]{0,80}Attribution-NonCommercial/i.test(t)) return "CC-BY-NC-4.0";
  /* CC0 is the licence the reference libraries in this fleet carry, and the gate knew every
   * Creative Commons licence except the one that asks for nothing back. `repertory-reader`'s
   * LICENSE opens "CC0 1.0 Universal — public domain dedication" and was reported as "no licence
   * this gate recognises" — a check that only knows the licences it was written against, which is
   * the same defect as the proprietary and the free-for-personal-use grants above. */
  /* Returned in the words a README uses, not in SPDX form: the check compares this string
   * against the README, and a repository writes "Creative Commons Attribution 4.0 International",
   * never "CC-BY-4.0". Returning the code made the licence recognisable and the README wrong. */
  if (/\bCC0[\s-]*1\.0\b/i.test(t)) return "CC0 1.0";
  if (/Creative Commons[\s\S]{0,80}Attribution-ShareAlike/i.test(t)) return "Creative Commons Attribution-ShareAlike";
  if (/Creative Commons[\s\S]{0,80}Attribution/i.test(t)) return "Creative Commons Attribution 4.0";
  return "";
}

function meta(opts) {
  opts = opts || {};
  var root = path.resolve(opts.root || ".");
  var failures = [], checked = 0;
  var version = (read(root, "VERSION") || "").trim();

  var changelog = read(root, "CHANGELOG.md");
  if (version && changelog) {
    checked++;
    /* `## 1.4.0`, `## v1.4.0` and `## [1.4.0] — 2026-11-22` are all the same claim. art-kit uses
     * the bracketed form with an em dash, and the first version of this pattern read it as "no
     * version heading" — a check reporting a format, not a fact. */
    var m = /^##+\s+\[?v?(\d+\.\d+\.\d+)\]?/m.exec(changelog);
    if (!m) failures.push({ file: "CHANGELOG.md", reason: "no version heading to compare with VERSION " + version });
    else if (m[1] !== version) failures.push({ file: "CHANGELOG.md", reason: "newest heading is " + m[1] + ", VERSION is " + version });
  }

  var pkg = read(root, "package.json");
  if (version && pkg) {
    checked++;
    var parsed = null;
    try { parsed = JSON.parse(pkg); } catch (e) { failures.push({ file: "package.json", reason: "not valid JSON" }); }
    if (parsed && parsed.version && parsed.version !== version) {
      failures.push({ file: "package.json", reason: "version is " + parsed.version + ", VERSION is " + version });
    }
  }

  var licenceText = read(root, "LICENSE") || read(root, "LICENSE.md");
  var readme = read(root, "README.md");
  if (licenceText && readme) {
    checked++;
    var named = licenceIn(licenceText);
    if (!named) {
      /* A bespoke grant is a licence, and no pattern list will ever hold every one: this fleet has
       * "Free to Use" (copyright retained, resale not) and "Personal Use Only". Guessing at those in
       * prose would make the gate accept almost anything. So a repository may *declare* its licence
       * in GATE.json, and the gate still checks the declaration against the README — the agreement is
       * checked, not the wording of a grant nobody has seen before. */
      try {
        var gateFile = JSON.parse(fs.readFileSync(path.join(root, "GATE.json"), "utf8")) || {};
        if (gateFile.licence) named = String(gateFile.licence);
      } catch (e) { /* no GATE.json is the normal case */ }
    }
    if (!named) failures.push({ file: "LICENSE", reason: "no licence this gate recognises" });
    else {
      /* Compare the words, not the punctuation or the noun. "CC-BY-NC-SA" and "CC BY-NC-SA 4.0" are
       * the same licence; so are "PolyForm Noncommercial 1.0.0" in a licence file and "PolyForm
       * Noncommercial License 1.0.0" in prose. Both were reported as a README that does not name
       * its licence, which is a check reading its own formatting. */
      var norm = function (x) {
        return String(x).toLowerCase().replace(/\b(?:licen[cs]e|licence)\b/g, " ").replace(/[^a-z0-9.]+/g, " ").trim();
      };
      if (norm(readme).indexOf(norm(named)) === -1) {
        failures.push({ file: "README.md", reason: "does not name the licence LICENSE carries (" + named + ")" });
      }
    }
  }

  return result("meta", failures, checked, { version: version });
}

/* ---------------- claims ---------------- */

/* A suite that could not run because something it needs is not installed says so in its own
 * output, and that message is not a claim about the repository. It used to be reported as one:
 * `python3 -m pytest tests -q` dying with `No module named pytest` produced "exited 1 — the
 * suite the README describes does not pass" and "printed no \"N passed\" line", and both were
 * false — the suite never ran. A gate that reports the environment as the code is a gate whose
 * red means nothing. The pattern is the message naming the missing thing; it is only read when
 * the runner already failed, so a suite that passes is never second-guessed. */
var MISSING_DEP = [
  /No module named ['"]?([A-Za-z0-9_.\-]+)['"]?/,
  /Cannot find module ['"]([^'"]+)['"]/,
  /\b([A-Za-z0-9_.\-]+) is not installed\b/i,
  /(?:^|[\s:])([A-Za-z0-9_.\-\/]+): (?:command )?not found\b/
];

function missingDependency(text) {
  for (var i = 0; i < MISSING_DEP.length; i++) {
    var m = MISSING_DEP[i].exec(text);
    if (m) return m[0].trim();
  }
  return null;
}

function claims(opts) {
  opts = opts || {};
  var root = path.resolve(opts.root || ".");
  var readme = read(root, "README.md");
  var failures = [], checked = 0;
  if (!readme) return result("claims", [{ file: "README.md", reason: "no README to state a count" }], 0);
  /* Every "N passed" the README states, not just the first. A suite whose count depends on an
   * optional toolchain states two numbers ("28 without typst, 32 with"), and reading only the
   * first makes the check fail in the environment that has the tool and pass in the one that
   * does not — which is a check that reports the environment, not the claim. */
  var stated = [], re = /(\d[\d,]*)\s+pass(?:ed|ing)/gi, m;
  while ((m = re.exec(readme))) stated.push(Number(m[1].replace(/,/g, "")));
  if (!stated.length) return result("claims", [{ file: "README.md", reason: "states no \"N passed\" count, so nothing can be checked" }], 0);
  checked++;

  /* The suite a repository runs, discovered rather than assumed. A Python repository with
   * `tests/test_x.py` was being checked by running `node test-node.js`, which printed nothing and
   * failed with "printed no N passed line" — a check reporting the language it was written in. */
  var runner = opts.runner;
  if (!runner) {
    /* A repository whose suite is a set of standalone scripts knows how to run itself; GATE.json
     * can say so. All4ONE's tests are one file per tool, and pytest stops on the first sys.exit. */
    try {
      var gate = JSON.parse(fs.readFileSync(path.join(root, "GATE.json"), "utf8")) || {};
      if (gate.runner) runner = gate.runner;
    } catch (e) { /* no GATE.json is the normal case */ }
  }
  if (!runner) {
    if (fs.existsSync(path.join(root, "test-node.js"))) runner = "node test-node.js";
    else {
      var pyTests = [];
      try {
        /* `test_x.py` and `x_test.py` are both conventions, and pico uses the second. */
        pyTests = fs.readdirSync(path.join(root, "tests")).filter(function (f) { return /^(?:test_.*|.*_test)\.py$/.test(f); });
      } catch (e) { pyTests = []; }
      /* One test file: run it. Several: pytest, which prints the count in the same shape. A
       * repository with seventeen suites was being checked by running a file that does not exist,
       * so the check reported "the suite does not pass" about a suite it never ran. */
      runner = pyTests.length === 1 ? "python3 tests/" + pyTests[0]
        : pyTests.length > 1 ? "python3 -m pytest tests -q"
        : "node test-node.js";
    }
  }
  var run = cp.spawnSync(runner, { cwd: root, shell: true, encoding: "utf8", timeout: opts.timeout || 300000 });
  if (run.error) return result("claims", [{ file: "README.md", reason: "could not run \"" + runner + "\": " + run.error.message }], checked);
  var output = String(run.stdout || "");
  var stderr = String(run.stderr || "");
  var missing = run.status !== 0 ? missingDependency(output + "\n" + stderr) : null;
  if (missing) {
    return result("claims", [{
      file: runner,
      reason: "the runner is not installed in this environment (" + missing + "), so the README's count (" + stated.join(" or ") + ") could not be checked — this is the environment, not the repository"
    }], checked, { stated: stated, printed: null, missing: missing });
  }
  if (run.status !== 0) {
    failures.push({ file: runner, reason: "exited " + run.status + " — the suite the README describes does not pass" });
  }
  var printed = null, m2;
  var reOut = /(\d[\d,]*)\s+passed/gi;
  while ((m2 = reOut.exec(output))) printed = Number(m2[1].replace(/,/g, ""));
  if (printed === null) failures.push({ file: runner, reason: "printed no \"N passed\" line" });
  else if (stated.indexOf(printed) === -1) {
    failures.push({ file: "README.md", reason: "states " + stated.join(" or ") + " passed, the suite printed " + printed });
  }

  return result("claims", failures, checked, { stated: stated, printed: printed });
}

/* ---------------- docs ---------------- */

function docs(opts) {
  opts = opts || {};
  var root = path.resolve(opts.root || ".");
  var src = opts.src || ".";
  var files = walk(root, src === "." ? "" : src, function (rel) { return /\.(?:js|mjs|cjs)$/i.test(rel) && !/^test|\.test\./i.test(path.basename(rel)); });
  var failures = [], checked = 0;
  files.forEach(function (rel) {
    var text = read(root, rel);
    if (text === null) return;
    var lines = text.split("\n");
    lines.forEach(function (line, i) {
      var m = /^(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/.exec(line);
      if (!m) return;
      checked++;
      var documented = false;
      for (var back = 1; back <= 3 && i - back >= 0; back++) {
        if (/\*\/\s*$/.test(lines[i - back])) { documented = true; break; }
      }
      if (!documented) failures.push({ file: rel, line: i + 1, reason: "exports." + m[1] + " has no JSDoc block above it" });
    });
  });
  return result("docs", failures, checked, { files: files.length });
}

/* ---------------- assets ---------------- */

function assets(opts) {
  opts = opts || {};
  var root = path.resolve(opts.root || ".");
  var allow = opts.allow || LICENCES;
  var manifestPath = opts.manifest || "ASSETS.json";
  var raw = read(root, manifestPath);
  var failures = [], checked = 0;
  if (raw === null) return result("assets", [{ file: manifestPath, reason: "no asset manifest" }], 0);
  var manifest = null;
  try { manifest = JSON.parse(raw); } catch (e) { return result("assets", [{ file: manifestPath, reason: "not valid JSON" }], 0); }
  var list = manifest.assets || [];
  var declared = {};
  list.forEach(function (entry) {
    checked++;
    if (!entry || !entry.path) { failures.push({ file: manifestPath, reason: "an entry has no path" }); return; }
    declared[entry.path] = true;
    if (!entry.source) failures.push({ file: entry.path, reason: "no source (a URL, or \"own\")" });
    if (!entry.licence) failures.push({ file: entry.path, reason: "no licence" });
    else if (allow.indexOf(entry.licence) === -1) failures.push({ file: entry.path, reason: "licence \"" + entry.licence + "\" is not in the allow list" });
    if (!fs.existsSync(path.join(root, entry.path))) failures.push({ file: entry.path, reason: "declared but not on disk" });
  });
  /* A test corpus is not a shipped asset. The_Browser's WPT import alone holds thousands of
   * SVGs that are the input to a renderer; demanding a licence and a source for each turned this
   * gate into a demand for paperwork about somebody else's test data. */
  var ASSET_SKIP = /^(?:tests?|fixtures?|meta|node_modules|third_party|wpt-import)\//i;
  var assetIgnore = [];
  try { assetIgnore = (JSON.parse(fs.readFileSync(path.join(root, "GATE.json"), "utf8")) || {}).ignore || []; } catch (e) { assetIgnore = []; }
  var onDisk = walk(root, "", function (rel) {
    if (assetIgnore.some(function (prefix) { return rel.indexOf(prefix) === 0; })) return false;
    return ASSET_EXT.indexOf(path.extname(rel).toLowerCase()) !== -1 &&
      !ASSET_SKIP.test(rel) && rel.indexOf("/tests/") === -1 && rel.indexOf("/Tests/") === -1 &&
      rel.indexOf("/wpt-import/") === -1;
  });
  onDisk.forEach(function (rel) {
    if (!declared[rel]) failures.push({ file: rel, reason: "is an asset with no ASSETS.json entry" });
  });
  return result("assets", failures, checked, { onDisk: onDisk.length });
}

/* ---------------- runner and CLI ---------------- */


/* ---------------- live ---------------- */

/**
 * The page still says what the repository says it says.
 *
 * Ported from `drsohil-site`'s `scripts/check-live.mjs`, which was written for one
 * repository and is the same check every repository with a published page needs: a failed
 * deploy leaves an old bundle online, so the live page can show an old number while the
 * source is correct. The check reads the page and asserts every figure the caller declares.
 *
 * Two rules carried over from the original, because they are the whole value:
 *   - a figure that cannot be read is a **failure**, never a match (silence hides a broken page);
 *   - the fetcher is injected, so the check is testable with no network at all.
 *
 *   await G.live({ url: "https://example.org/", expect: { "followers": "12,400" }, fetch: globalThis.fetch })
 *
 * @param {{url:string, expect:object|string[], fetch:Function, timeout?:number}} opts
 * @returns {Promise<{gate:string, ok:boolean, failures:Array, checked:number, url:string}>}
 */
function live(opts) {
  opts = opts || {};
  var url = opts.url;
  var expect = opts.expect || {};
  var pairs = Array.isArray(expect)
    ? expect.map(function (v) { return [String(v), String(v)]; })
    : Object.keys(expect).map(function (k) { return [k, String(expect[k])]; });

  function done(failures, checked) {
    return { gate: "live", ok: failures.length === 0, failures: failures, checked: checked || 0, url: url };
  }

  if (!url) return Promise.resolve(done([{ file: "-", reason: "no url given, so there is nothing live to check" }], 0));
  if (!pairs.length) return Promise.resolve(done([{ file: "-", reason: "no figures declared, so a green run would mean nothing" }], 0));
  var doFetch = opts.fetch || (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return Promise.resolve(done([{ file: "-", reason: "no fetch available in this runtime" }], 0));

  var timer = null;
  var timeout = opts.timeout || 20000;
  var timeoutPromise = new Promise(function (_resolve, reject) {
    timer = setTimeout(function () { reject(new Error("timed out after " + timeout + " ms")); }, timeout);
  });

  return Promise.race([
    Promise.resolve().then(function () { return doFetch(url); }).then(function (res) {
      if (res && typeof res === "object" && "ok" in res && !res.ok) throw new Error("HTTP " + res.status + " for " + url);
      return res && typeof res.text === "function" ? res.text() : String(res);
    }),
    timeoutPromise
  ]).then(function (body) {
    clearTimeout(timer);
    var text = String(body || "");
    var failures = [], checked = 0;
    pairs.forEach(function (pair) {
      checked++;
      if (text.indexOf(pair[1]) === -1) {
        failures.push({ file: url, reason: "the page does not show " + pair[0] + " (" + pair[1] + ") — a stale bundle or a failed deploy" });
      }
    });
    return done(failures, checked);
  }).catch(function (err) {
    clearTimeout(timer);
    return done([{ file: url, reason: "could not read the page: " + (err && err.message ? err.message : String(err)) }], 0);
  });
}

var GATES = { links: links, meta: meta, claims: claims, docs: docs, assets: assets };

function run(names, opts) {
  var out = [];
  [].concat(names || Object.keys(GATES)).forEach(function (name) {
    if (!GATES[name]) throw new Error("gate-kit: no gate called \"" + name + "\"");
    out.push(GATES[name](opts));
  });
  return out;
}

function format(results) {
  var lines = [];
  results.forEach(function (r) {
    lines.push((r.ok ? "ok    " : "FAIL  ") + r.gate + "  (" + r.checked + " checked)");
    r.failures.forEach(function (f) {
      var where = f.page || f.file || "";
      if (f.line) where += ":" + f.line;
      lines.push("        " + where + (where ? " — " : "") + f.reason);
    });
  });
  return lines.join("\n");
}

function cli(argv) {
  var names = [], opts = {}, warn = false, json = false;
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (a === "--warn") warn = true;
    else if (a === "--json") json = true;
    else if (a === "--help" || a === "-h") { console.log("node gate-kit.js links meta claims docs assets [dir] [--warn] [--json] [--root D] [--src D] [--ignore P] [--runner CMD]"); return RC_CLEAN; }
    else if (a === "--root") opts.root = argv[++i];
    else if (a === "--src") opts.src = argv[++i];
    else if (a === "--runner") opts.runner = argv[++i];
    else if (a === "--manifest") opts.manifest = argv[++i];
    else if (a === "--ignore") opts.ignore = (opts.ignore || []).concat(argv[++i]);
    else if (a.charAt(0) === "-") { console.error("gate-kit: unknown flag " + a); return RC_USAGE; }
    else if (GATES[a]) names.push(a);
    else if (fs.existsSync(a) && fs.statSync(a).isDirectory()) opts.root = a;
    else { console.error("gate-kit: \"" + a + "\" is neither a gate nor a directory"); return RC_USAGE; }
  }
  var results;
  try { results = run(names.length ? names : Object.keys(GATES), opts); }
  catch (e) { console.error(String(e.message)); return RC_USAGE; }
  if (json) console.log(JSON.stringify(results, null, 2));
  else console.log(format(results));
  var failed = results.some(function (r) { return !r.ok; });
  return failed ? (warn ? RC_CLEAN : RC_FAIL) : RC_CLEAN;
}

module.exports = {
  version: VERSION,
  gates: Object.keys(GATES),
  links: links, meta: meta, claims: claims, docs: docs, assets: assets, live: live,
  run: run, format: format, cli: cli,
  LICENCES: LICENCES.slice(), ASSET_EXT: ASSET_EXT.slice(),
  RC_CLEAN: RC_CLEAN, RC_FAIL: RC_FAIL, RC_USAGE: RC_USAGE
};

if (require.main === module) process.exit(cli(process.argv.slice(2)));
