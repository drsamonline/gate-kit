/* gate-kit's own suite. Every gate is run against a small repository built on disk,
 * first correct, then with one defect planted — because a gate that never fails is
 * a gate that checks nothing.
 *
 *   node test-node.js
 */
"use strict";
var path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
var G = require(path.join(__dirname, "gate-kit.js"));
var T = require(path.join(__dirname, "test-kit.js"));
var t = T.create({ name: "gate-kit" });

var TMP = path.join(os.tmpdir(), "gate-kit-test-" + process.pid);
function rm(p) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { } }
function put(root, rel, text) {
  var abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}
rm(TMP);

var POLYFORM = "Required Notice: Copyright 2026 Dr Sohil Momin\n\n# PolyForm Noncommercial License 1.0.0\n\n<https://polyformproject.org/licenses/noncommercial/1.0.0>\n";

function goodRepo(dir) {
  put(dir, "VERSION", "1.0.0\n");
  put(dir, "CHANGELOG.md", "# Changelog\n\n## 1.0.0 — 2026-12-16\n\n- First release.\n");
  put(dir, "package.json", JSON.stringify({ name: "fixture", version: "1.0.0" }, null, 2) + "\n");
  put(dir, "LICENSE", POLYFORM);
  put(dir, "README.md", "# fixture\n\nLicence: PolyForm Noncommercial 1.0.0.\n\n46 passed on the last run.\n");
  put(dir, "docs/index.html", '<!doctype html><html><head><link rel="stylesheet" href="./a.css"></head><body><a href="https://github.com/drsamonline/x">src</a><script src="./a.js"></script></body></html>\n');
  put(dir, "docs/a.css", "h1{color:#14110e}\n");
  put(dir, "docs/a.js", "window.x = 1;\n");
  put(dir, "docs/assets/icon.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"8\" height=\"8\"></svg>\n");
  put(dir, "ASSETS.json", JSON.stringify({ assets: [{ path: "docs/assets/icon.svg", source: "own", licence: "own" }] }, null, 2) + "\n");
  put(dir, "src/app.js", "/** Adds one. */\nexports.add = function (n) { return n + 1; };\n");
  put(dir, "test-node.js", 'console.log("\\n46 passed, 0 failed");\nprocess.exit(0);\n');
  return dir;
}

function badRepo(dir) {
  goodRepo(dir);
  put(dir, "CHANGELOG.md", "# Changelog\n\n## 0.9.0 — 2026-11-01\n\n- Older.\n");
  put(dir, "package.json", JSON.stringify({ name: "fixture", version: "0.9.0" }) + "\n");
  put(dir, "README.md", "# fixture\n\nLicence: MIT.\n\n99 passed on the last run.\n");
  put(dir, "docs/index.html", '<!doctype html><html><head><link rel="stylesheet" href="./gone.css"></head><body><img src="https://example.com/x.png" alt=""><script src="./a.js"></script></body></html>\n');
  put(dir, "src/app.js", "exports.undocumented = function () { return 1; };\n");
  put(dir, "docs/assets/loose.png", "not really a png");
  put(dir, "docs/assets/extra.png", "undeclared");
  put(dir, "ASSETS.json", JSON.stringify({ assets: [
    { path: "docs/assets/icon.svg", source: "own", licence: "own" },
    { path: "docs/assets/absent.svg", source: "own", licence: "own" },
    { path: "docs/assets/loose.png", source: "own", licence: "WTFPL" }
  ] }, null, 2) + "\n");
  return dir;
}

var good = goodRepo(path.join(TMP, "good"));
var bad = badRepo(path.join(TMP, "bad"));

/* ---------- links ---------- */

var gl = G.links({ root: good });
t.ok("links passes a repo whose references resolve", gl.ok, JSON.stringify(gl.failures));
t.eq("links counted the two local references", gl.checked, 2);

var bl = G.links({ root: bad });
t.ok("links fails a missing stylesheet", bl.failures.some(function (f) { return f.ref === "./gone.css"; }), JSON.stringify(bl.failures));
t.ok("links fails an off-origin src", bl.failures.some(function (f) { return /off-origin/.test(f.reason); }));
t.eq("links reports one failure per broken reference", bl.failures.length, 2);

var ignored = G.links({ root: bad, pages: ["docs/index.html"], ignore: ["docs/"] });
t.eq("links honours --ignore", ignored.checked, 0);
t.eq("links counts what it skipped", ignored.skipped, 1);

/* ---------- meta ---------- */

var gm = G.meta({ root: good });
t.ok("meta passes a repo whose version and licence agree", gm.ok, JSON.stringify(gm.failures));
t.eq("meta read the version", gm.version, "1.0.0");

var bm = G.meta({ root: bad });
t.ok("meta fails a changelog behind VERSION", bm.failures.some(function (f) { return /newest heading is 0\.9\.0/.test(f.reason); }), JSON.stringify(bm.failures));
t.ok("meta fails a package.json behind VERSION", bm.failures.some(function (f) { return /package\.json/.test(f.file); }));
t.ok("meta fails a README naming another licence", bm.failures.some(function (f) { return /does not name the licence/.test(f.reason); }));
t.eq("meta reports all three disagreements", bm.failures.length, 3);

var empty = path.join(TMP, "bare");
put(empty, "README.md", "# bare\n");
t.ok("meta skips the checks it cannot make", G.meta({ root: empty }).ok);
t.eq("meta checked nothing in a bare repo", G.meta({ root: empty }).checked, 0);

/* ---------- claims ---------- */

var gc = G.claims({ root: good });
t.ok("claims passes when the README matches the suite", gc.ok, JSON.stringify(gc.failures));
t.eq("claims read every stated count", gc.stated, [46]);
t.eq("claims read the printed count", gc.printed, 46);

var bc = G.claims({ root: bad });
t.ok("claims fails a README count the suite does not print", bc.failures.some(function (f) { return /states 99 passed, the suite printed 46/.test(f.reason); }), JSON.stringify(bc.failures));

var failing = path.join(TMP, "failing");
put(failing, "README.md", "# failing\n\n46 passed.\n");
put(failing, "test-node.js", 'console.log("\\n46 passed, 0 failed");\nprocess.exit(1);\n');
t.ok("claims fails a suite that exits non-zero", !G.claims({ root: failing }).ok);

var silent = path.join(TMP, "silent");
put(silent, "README.md", "# silent\n\n46 passed.\n");
put(silent, "test-node.js", 'console.log("nothing to report");\n');
t.ok("claims fails a suite that prints no count", !G.claims({ root: silent }).ok);

var noclaim = path.join(TMP, "noclaim");
put(noclaim, "README.md", "# noclaim\n\nNo number here.\n");
t.ok("claims fails a README that states no count", !G.claims({ root: noclaim }).ok);

/* A runner that is not installed is the environment, not the repository. Before this rule the
 * two failures said the suite did not pass and printed no count — both false: it never ran.
 * The fixtures below are the three real shapes, measured: pytest missing its own module, a node
 * suite whose jsdom is absent, and a runner name that does not exist. */
var nopytest = path.join(TMP, "nopytest");
put(nopytest, "README.md", "# nopytest\n\n46 passed.\n");
put(nopytest, "tests/test_a.py", "print('ok')\n");
put(nopytest, "tests/test_b.py", "print('ok')\n");
put(nopytest, "GATE.json", JSON.stringify({ runner: "python3 -c \"import sys; sys.stderr.write('No module named pytest\\n'); sys.exit(1)\"" }));
var np = G.claims({ root: nopytest });
t.ok("claims does not blame the suite when its runner is not installed", np.failures.every(function (f) { return !/does not pass|printed no/.test(f.reason); }), JSON.stringify(np.failures));
t.ok("claims names the missing module", /No module named pytest/.test(np.failures[0].reason), JSON.stringify(np.failures));
t.ok("claims says it is the environment, not the repository", /environment, not the repository/.test(np.failures[0].reason), JSON.stringify(np.failures));
t.eq("claims records the missing dependency", np.missing, "No module named pytest");
t.ok("claims still fails — an unchecked count is not a pass", !np.ok);

var nojsdom = path.join(TMP, "nojsdom");
put(nojsdom, "README.md", "# nojsdom\n\n46 passed.\n");
put(nojsdom, "test-node.js", 'console.log("42 passed, 4 failed"); console.log("FAIL  failedSave passes a page (jsdom is not installed (pass opts.JSDOM))"); process.exit(1);\n');
var nj = G.claims({ root: nojsdom });
t.ok("claims does not compare the count when the suite could not run", nj.failures.every(function (f) { return !/states 46 passed/.test(f.reason); }), JSON.stringify(nj.failures));
t.ok("claims names jsdom", /jsdom is not installed/.test(nj.failures[0].reason), JSON.stringify(nj.failures));

var norunner = path.join(TMP, "norunner");
put(norunner, "README.md", "# norunner\n\n46 passed.\n");
put(norunner, "GATE.json", JSON.stringify({ runner: "definitely-not-a-real-runner --version" }));
var nr = G.claims({ root: norunner });
t.ok("claims names a runner that is not on the PATH", /not found/.test(nr.failures[0].reason), JSON.stringify(nr.failures));
t.ok("claims does not say the suite failed when the runner never started", nr.failures.every(function (f) { return !/does not pass/.test(f.reason); }), JSON.stringify(nr.failures));

/* A suite that passes while saying the same words is still a pass: the message is only read
 * when the runner already failed. */
var noted = path.join(TMP, "noted");
put(noted, "README.md", "# noted\n\n46 passed.\n");
put(noted, "test-node.js", 'console.log("note: jsdom is not installed, so the DOM cases are skipped"); console.log("46 passed, 0 failed");\n');
t.ok("a passing suite is not second-guessed by its own note", G.claims({ root: noted }).ok, JSON.stringify(G.claims({ root: noted }).failures));

/* And the rule must not excuse a suite that really does fail. */
var realfail = path.join(TMP, "realfail");
put(realfail, "README.md", "# realfail\n\n46 passed.\n");
put(realfail, "test-node.js", 'console.log("1 passed, 1 failed"); console.log("FAIL  the answer is 42 (expected 41)"); process.exit(1);\n');
var rf = G.claims({ root: realfail });
t.ok("a suite that really fails is still reported as failing", rf.failures.some(function (f) { return /the suite the README describes does not pass/.test(f.reason); }), JSON.stringify(rf.failures));
t.eq("a real failure records no missing dependency", rf.missing, undefined);

/* ---------- docs ---------- */

var gd = G.docs({ root: good, src: "src" });
t.ok("docs passes a documented export", gd.ok, JSON.stringify(gd.failures));
t.eq("docs checked one export", gd.checked, 1);

var bd = G.docs({ root: bad, src: "src" });
t.ok("docs fails an export with no JSDoc", bd.failures.some(function (f) { return /undocumented/.test(f.reason); }), JSON.stringify(bd.failures));
t.eq("docs names the line", bd.failures[0].line, 1);

/* ---------- assets ---------- */

var ga = G.assets({ root: good });
t.ok("assets passes a declared asset", ga.ok, JSON.stringify(ga.failures));
t.eq("assets checked the one entry", ga.checked, 1);

var ba = G.assets({ root: bad });
t.ok("assets fails an asset with no entry", ba.failures.some(function (f) { return f.file === "docs/assets/extra.png" && /no ASSETS\.json entry/.test(f.reason); }), JSON.stringify(ba.failures));
t.ok("assets fails an entry with no file behind it", ba.failures.some(function (f) { return /declared but not on disk/.test(f.reason); }));
t.ok("assets fails a licence outside the allow list", ba.failures.some(function (f) { return /not in the allow list/.test(f.reason); }));

var custom = G.assets({ root: bad, allow: ["own", "WTFPL"] });
t.ok("assets honours a custom allow list", !custom.failures.some(function (f) { return /allow list/.test(f.reason); }));

var nomanifest = path.join(TMP, "nomanifest");
put(nomanifest, "README.md", "# x\n");
t.ok("assets fails a repo with no manifest", !G.assets({ root: nomanifest }).ok);

/* ---------- runner and CLI ---------- */

var all = G.run(["links", "meta", "claims", "docs", "assets"], { root: good, src: "src" });
t.eq("run() returns one result per gate", all.length, 5);
t.ok("run() passes on the good repo", all.every(function (r) { return r.ok; }), G.format(all));
t.throws("run() rejects an unknown gate", function () { G.run(["nope"], { root: good }); }, "no gate called");

var printed = G.format(all);
t.ok("format() prints a line per gate", /^ok {4}links/.test(printed), printed.split("\n")[0]);

function cli(args, cwd) {
  return cp.spawnSync(process.execPath, [path.join(__dirname, "gate-kit.js")].concat(args), { cwd: cwd || __dirname, encoding: "utf8" });
}
var cliGood = cli(["links", "meta", "claims", "docs", "assets", "--src", "src", "--root", good]);
t.eq("CLI exits 0 on the good repo", cliGood.status, G.RC_CLEAN);
t.ok("CLI prints the gate lines", /ok {4}meta/.test(cliGood.stdout), cliGood.stdout);

var cliBad = cli(["links", "--root", bad]);
t.eq("CLI exits 3 on a broken reference", cliBad.status, G.RC_FAIL);

var cliWarn = cli(["links", "--root", bad, "--warn"]);
t.eq("CLI --warn reports and exits 0", cliWarn.status, G.RC_CLEAN);
t.ok("CLI --warn still names the failure", /FAIL {2}links/.test(cliWarn.stdout));

var cliJson = cli(["meta", "--root", good, "--json"]);
t.eq("CLI --json emits parseable JSON", JSON.parse(cliJson.stdout)[0].gate, "meta");

var cliUsage = cli(["not-a-gate-or-dir"]);
t.eq("CLI exits 4 on a bad argument", cliUsage.status, G.RC_USAGE);

/* ---------- the gate on its own repository ---------- */

var selfLinks = G.links({ root: __dirname });
t.ok("links passes on this repository's own docs", selfLinks.ok, JSON.stringify(selfLinks.failures));
t.ok("this repository's README names the licence LICENSE carries", G.meta({ root: __dirname }).failures.every(function (f) { return f.file !== "README.md"; }), JSON.stringify(G.meta({ root: __dirname }).failures));
t.ok("assets passes on this repository's own manifest", G.assets({ root: __dirname }).ok, JSON.stringify(G.assets({ root: __dirname }).failures));

/* ---------- the module's own shape ---------- */

t.eq("version is 1.0.0", G.version, "1.0.0");
t.eq("five gates", G.gates, ["links", "meta", "claims", "docs", "assets"]);
t.ok("the licence allow list carries PolyForm", G.LICENCES.indexOf("PolyForm-Noncommercial-1.0.0") !== -1);


/* a changelog heading may be bracketed and dated: art-kit uses "## [1.4.0] — 2026-11-22" */
(function () {
  var dir = path.join(TMP, "bracketed");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "1.4.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## [1.4.0] — 2026-11-22\n\nnotes\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: PolyForm Noncommercial 1.0.0\n");
  var r = G.meta({ root: dir });
  t.ok("a bracketed version heading is read", r.ok, JSON.stringify(r.failures));
})();


/* a Python repository's suite is discovered, not assumed to be node */
(function () {
  var dir = path.join(TMP, "pysuite");
  fs.mkdirSync(path.join(dir, "tests"), { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "1.0.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 1.0.0\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: PolyForm Noncommercial 1.0.0\n\n7 passed, 0 failed\n");
  fs.writeFileSync(path.join(dir, "tests", "test_x.py"), "print('7 passed, 0 failed')\n");
  var r = G.claims({ root: dir });
  t.ok("a python repository's suite is found and run", r.ok, JSON.stringify(r.failures));
})();


/* a root-relative link is a site path, not a file beside the page */
(function () {
  var dir = path.join(TMP, "rootrel");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), '<a href="/">hub</a> <a href="missing.css">x</a>');
  var r = G.links({ root: dir });
  t.eq("a root-relative link is skipped, not failed", r.failures.length, 1);
  t.eq("…and the broken local one is still caught", r.failures[0].ref, "missing.css");
})();


/* a repository's own proprietary licence is a licence */
(function () {
  var dir = path.join(TMP, "proprietary");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "1.0.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 1.0.0\n");
  fs.writeFileSync(path.join(dir, "LICENSE"), "Copyright (c) 2026. All rights reserved.\n\nFORGE PROPRIETARY LICENCE (dual-licensed)\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: Proprietary, dual-licensed.\n");
  var r = G.meta({ root: dir });
  t.ok("a proprietary licence is recognised", r.ok, JSON.stringify(r.failures));
})();


/* CC0 is a licence, and the gate knew every Creative Commons licence except it */
(function () {
  var dir = path.join(TMP, "cc0");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "2.1.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 2.1.0\n");
  fs.writeFileSync(path.join(dir, "LICENSE"), "CC0 1.0 Universal - public domain dedication\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nThe reader is CC0 1.0.\n");
  var r = G.meta({ root: dir });
  t.ok("a CC0 licence is recognised", r.ok, JSON.stringify(r.failures));
})();

/* a CC BY licence is not swallowed by the CC BY-NC branch */
(function () {
  var dir = path.join(TMP, "ccby");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "1.0.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 1.0.0\n");
  fs.writeFileSync(path.join(dir, "LICENSE"), "Creative Commons Attribution 4.0 International\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: Creative Commons Attribution 4.0 International.\n");
  var r = G.meta({ root: dir });
  t.ok("a CC BY licence is recognised", r.ok, JSON.stringify(r.failures));
})();


/* a code sample is not a resource the page loads */
(function () {
  var dir = path.join(TMP, "codesample");
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(dir, "docs"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "index.html"),
    '<html><body><p>Do not do this:</p>' +
    '<pre><code>&lt;script src="https://cdn.example.com/lib.min.js"&gt;&lt;/script&gt;</code></pre>' +
    '<p>Do this instead:</p><pre><code>&lt;iframe src="https://example.com/app.html"&gt;&lt;/iframe&gt;</code></pre>' +
    '</body></html>');
  t.eq("an escaped code sample is not a resource the page loads", G.links({ root: dir }).failures.length, 0);
  fs.writeFileSync(path.join(dir, "docs", "index.html"),
    '<html><body><script src="https://cdn.example.com/lib.min.js"></script></body></html>');
  t.ok("…and a real off-origin src on the same page is still caught",
       G.links({ root: dir }).failures.some(function (f) { return /off-origin/.test(f.reason); }));
})();


/* a bespoke grant can be declared, and the declaration is still checked against the README */
(function () {
  var dir = path.join(TMP, "bespoke");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "1.0.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 1.0.0\n");
  fs.writeFileSync(path.join(dir, "LICENSE"), "Free to Use\n\nCopyright is retained by the author.\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: Free to Use.\n");
  fs.writeFileSync(path.join(dir, "GATE.json"), JSON.stringify({ licence: "Free to Use" }));
  t.ok("a declared bespoke licence passes when the README names it", G.meta({ root: dir }).ok,
       JSON.stringify(G.meta({ root: dir }).failures));
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: MIT.\n");
  t.ok("a declared bespoke licence still fails when the README names another",
       G.meta({ root: dir }).failures.some(function (f) { return /does not name the licence/.test(f.reason); }));
})();


/* test corpora are not pages and not shipped assets */
(function () {
  var dir = path.join(TMP, "corpus");
  fs.mkdirSync(path.join(dir, "Tests", "input"), { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), "<html></html>");
  fs.writeFileSync(path.join(dir, "Tests", "input", "case.html"), '<img src="nowhere.png">');
  fs.writeFileSync(path.join(dir, "Tests", "input", "case.svg"), "<svg/>");
  fs.writeFileSync(path.join(dir, "ASSETS.json"), JSON.stringify({ assets: [] }));
  t.eq("a test corpus is not walked as pages", G.links({ root: dir }).failures.length, 0);
  t.eq("…nor as shipped assets", G.assets({ root: dir }).failures.length, 0);
})();


/* a repository may say how its own suite is run */
(function () {
  var dir = path.join(TMP, "ownrunner");
  fs.mkdirSync(path.join(dir, "tests"), { recursive: true });
  fs.writeFileSync(path.join(dir, "VERSION"), "1.0.0\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 1.0.0\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# x\n\nLicence: PolyForm Noncommercial 1.0.0\n\n9 passed, 0 failed\n");
  fs.writeFileSync(path.join(dir, "tests", "test_a.py"), "print('no')\n");
  fs.writeFileSync(path.join(dir, "tests", "test_b.py"), "print('no')\n");
  fs.writeFileSync(path.join(dir, "GATE.json"), JSON.stringify({ runner: "python3 -c \"print('9 passed, 0 failed')\"" }));
  var r = G.claims({ root: dir });
  t.ok("GATE.json can name the runner", r.ok, JSON.stringify(r.failures));
})();

rm(TMP);
process.exit(t.done());
