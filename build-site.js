// Builds index.html — minimal, Apple-styled dashboard that fetches live data
// from /api/bounties and auto-refreshes every 5 minutes.
const fs = require("fs");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>baghunter — pump.fun bounty radar</title>
<style>
  :root {
    --bg: #ffffff;
    --surface: #f7fdf9;
    --text: #0a0a0a;
    --muted: #6b7280;
    --faint: #c4cdd6;
    --hairline: rgba(0,0,0,0.08);
    --hairline-soft: rgba(0,0,0,0.05);
    --hover: rgba(0,214,114,0.05);
    --green: #00d672;
    --green-soft: rgba(0,214,114,0.12);
    --green-dark: #00b85e;
    --red: #dc2626;
    --shadow-sheet: 0 24px 80px rgba(0,0,0,0.12);
  }
  html.dark {
    --bg: #0a0e0c;
    --surface: #111a14;
    --text: #f0faf4;
    --muted: #6b7a72;
    --faint: #2a3d30;
    --hairline: rgba(0,214,114,0.12);
    --hairline-soft: rgba(0,214,114,0.07);
    --hover: rgba(0,214,114,0.06);
    --green: #00d672;
    --green-soft: rgba(0,214,114,0.15);
    --green-dark: #00ff87;
    --red: #f87171;
    --shadow-sheet: 0 24px 80px rgba(0,0,0,0.7);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: var(--bg); color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 15px; line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    transition: background .3s ease, color .3s ease;
  }
  a { color: inherit; text-decoration: none; }
  button { font-family: inherit; }
  ::selection { background: rgba(0,0,0,0.85); color: #fff; }
  html.dark ::selection { background: rgba(255,255,255,0.9); color: #000; }

  .wrap { max-width: 880px; margin: 0 auto; padding: 0 28px; }

  /* ── nav ─────────────────────────────────── */
  .nav {
    position: sticky; top: 0; z-index: 50;
    background: color-mix(in srgb, var(--bg) 82%, transparent);
    backdrop-filter: blur(16px) saturate(150%);
    -webkit-backdrop-filter: blur(16px) saturate(150%);
    border-bottom: 1px solid var(--hairline-soft);
  }
  .nav-inner {
    max-width: 880px; margin: 0 auto; padding: 18px 28px;
    display: flex; align-items: baseline; gap: 20px;
  }
  .brand { font-size: 16px; font-weight: 700; letter-spacing: -0.02em; color: var(--green); }
  .brand::after { content: "·"; color: var(--muted); margin-left: 1px; }
  .nav-status { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .nav-right { margin-left: auto; display: flex; gap: 18px; align-items: baseline; }
  .text-btn {
    background: none; border: none; cursor: pointer; padding: 0;
    font-size: 13px; color: var(--muted); transition: color .15s ease;
  }
  .text-btn:hover { color: var(--green); }

  /* ── hero ────────────────────────────────── */
  .hero { padding: 96px 0 72px; }
  .sec-label {
    font-size: 11px; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase;
    color: var(--muted); margin-bottom: 28px;
    font-variant-numeric: tabular-nums;
  }
  .hero h1 {
    font-size: clamp(34px, 5.4vw, 56px);
    font-weight: 600; letter-spacing: -0.035em; line-height: 1.04;
    max-width: 640px;
  }
  .hero h1 .dim { color: var(--faint); }
  .hero p {
    margin-top: 24px; font-size: 16px; color: var(--muted); max-width: 460px; line-height: 1.6;
  }

  /* ── stats ───────────────────────────────── */
  .stats {
    display: grid; grid-template-columns: repeat(4, 1fr);
    border-top: 1px solid var(--hairline); border-bottom: 1px solid var(--hairline);
    padding: 36px 0; gap: 24px;
  }
  .stat .v {
    font-size: clamp(22px, 3.2vw, 34px); font-weight: 600; letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }
  .stat .l {
    font-size: 11px; font-weight: 500; letter-spacing: 0.12em; text-transform: uppercase;
    color: var(--muted); margin-top: 6px;
  }

  /* ── toolbar ─────────────────────────────── */
  .toolbar {
    position: sticky; top: 57px; z-index: 40;
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
    padding: 20px 0 16px; margin-bottom: 4px;
    display: flex; align-items: center; gap: 22px; flex-wrap: wrap;
    border-bottom: 1px solid var(--hairline-soft);
  }
  .presets { display: flex; gap: 18px; }
  .presets button {
    background: none; border: none; cursor: pointer; padding: 2px 0;
    font-size: 14px; font-weight: 500; letter-spacing: -0.01em;
    color: var(--muted); transition: color .15s ease;
    border-bottom: 1px solid transparent;
  }
  .presets button:hover { color: var(--green); }
  .presets button.active { color: var(--green); border-bottom-color: var(--green); }
  .spacer { flex: 1; }
  .search {
    display: flex; align-items: baseline; gap: 8px;
  }
  .search input {
    background: none; border: none; outline: none;
    border-bottom: 1px solid var(--hairline);
    color: var(--text); font-size: 14px; font-family: inherit;
    padding: 2px 0; width: 160px; transition: border-color .2s ease, width .25s ease;
  }
  .search input:focus { border-bottom-color: var(--green); width: 220px; }
  .search input::placeholder { color: var(--faint); }
  .count { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }

  .cats {
    display: flex; gap: 8px; flex-wrap: wrap; padding: 16px 0 2px;
  }
  .cats button {
    background: none; cursor: pointer;
    border: 1px solid var(--hairline); border-radius: 999px;
    color: var(--muted); font-size: 12.5px; font-weight: 500;
    padding: 5px 14px; transition: all .15s ease;
    font-variant-numeric: tabular-nums;
  }
  .cats button:hover { border-color: var(--green); color: var(--green); }
  .cats button.active { background: var(--green); border-color: var(--green); color: #fff; }
  .cats button .c { opacity: .55; margin-left: 4px; }

  .subfilters {
    display: flex; gap: 26px; align-items: center; padding: 14px 0 6px;
    font-size: 12px; color: var(--muted);
  }
  .subfilters label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  input[type=range] {
    -webkit-appearance: none; appearance: none; width: 110px; height: 1px;
    background: var(--hairline); outline: none; cursor: pointer;
  }
  input[type=range]::-webkit-slider-thumb {
    -webkit-appearance: none; width: 13px; height: 13px; border-radius: 50%;
    background: var(--green); cursor: grab;
  }
  input[type=checkbox] {
    appearance: none; -webkit-appearance: none; width: 15px; height: 15px;
    border: 1px solid var(--hairline); border-radius: 4px; cursor: pointer;
    display: grid; place-items: center; background: var(--surface);
    transition: background .15s ease, border-color .15s ease;
  }
  input[type=checkbox]:checked { background: var(--green); border-color: var(--green); }
  input[type=checkbox]:checked::after {
    content: ""; width: 8px; height: 4.5px;
    border-left: 1.5px solid var(--bg); border-bottom: 1.5px solid var(--bg);
    transform: rotate(-45deg) translateY(-1px);
  }
  .val { color: var(--text); font-variant-numeric: tabular-nums; }

  /* ── loading ─────────────────────────────── */
  .loading { padding: 100px 0; text-align: center; color: var(--muted); font-size: 14px; }
  .loading .bar {
    width: 120px; height: 1px; margin: 0 auto 20px; background: var(--hairline);
    position: relative; overflow: hidden;
  }
  .loading .bar::after {
    content: ""; position: absolute; left: -40%; width: 40%; height: 100%;
    background: var(--green); animation: slide 1.1s ease-in-out infinite;
  }
  @keyframes slide { to { left: 110%; } }

  /* ── list ────────────────────────────────── */
  .row {
    display: flex; align-items: baseline; gap: 20px;
    padding: 20px 12px; margin: 0 -12px;
    border-bottom: 1px solid var(--hairline-soft);
    cursor: pointer; border-radius: 10px;
    transition: background .15s ease;
    animation: fade .35s ease both;
  }
  @keyframes fade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; } }
  .row:hover { background: var(--hover); }
  .idx {
    font-size: 12px; color: var(--faint); font-variant-numeric: tabular-nums;
    min-width: 34px; letter-spacing: 0.04em;
  }
  .row-main { flex: 1; min-width: 0; }
  .row-title {
    font-size: 16px; font-weight: 550; letter-spacing: -0.015em; line-height: 1.35;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .row-meta {
    margin-top: 4px; font-size: 12.5px; color: var(--muted);
    font-variant-numeric: tabular-nums;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .row-meta .warn { color: var(--red); }
  .row-meta .hot { color: var(--green); font-weight: 600; }
  .row-right { text-align: right; flex: none; }
  .row-reward {
    font-size: 16px; font-weight: 700; letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums; color: var(--green);
  }
  .row-score { font-size: 12px; color: var(--muted); margin-top: 4px; font-variant-numeric: tabular-nums; }

  .more {
    display: block; margin: 40px auto 0; background: none; cursor: pointer;
    border: 1px solid var(--hairline); border-radius: 999px;
    color: var(--text); font-size: 13px; font-weight: 500;
    padding: 10px 26px; transition: border-color .2s ease, color .2s ease;
  }
  .more:hover { border-color: var(--green); color: var(--green); }
  .empty { padding: 100px 0; text-align: center; color: var(--muted); font-size: 14px; }

  .to-top {
    position: fixed; bottom: 28px; right: 28px; z-index: 60;
    width: 40px; height: 40px; border-radius: 50%; cursor: pointer;
    background: var(--surface); border: 1px solid var(--hairline);
    color: var(--text); font-size: 15px;
    display: grid; place-items: center;
    opacity: 0; pointer-events: none; transform: translateY(8px);
    transition: opacity .25s ease, transform .25s ease, border-color .2s ease;
    box-shadow: 0 4px 16px rgba(0,0,0,0.08);
  }
  .to-top.show { opacity: 1; pointer-events: auto; transform: none; }
  .to-top:hover { border-color: var(--green); color: var(--green); }

  /* ── footer ──────────────────────────────── */
  .footer {
    margin-top: 96px; padding: 28px 0 48px; border-top: 1px solid var(--hairline);
    display: flex; gap: 24px; flex-wrap: wrap;
    font-size: 12px; color: var(--muted);
  }
  .footer a { border-bottom: 1px solid var(--hairline); transition: border-color .15s ease, color .15s ease; }
  .footer a:hover { border-color: var(--green); color: var(--green); }

  /* ── sheet ───────────────────────────────── */
  .overlay {
    position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; padding: 24px;
    background: rgba(0,0,0,0.32);
    opacity: 0; pointer-events: none; transition: opacity .22s ease;
  }
  html.dark .overlay { background: rgba(0,0,0,0.6); }
  .overlay.show { opacity: 1; pointer-events: auto; }
  .sheet {
    background: var(--surface); border-radius: 18px; border: 1px solid var(--hairline-soft);
    max-width: 600px; width: 100%; max-height: 85vh; overflow-y: auto; padding: 40px;
    box-shadow: var(--shadow-sheet);
    transform: translateY(16px); transition: transform .28s cubic-bezier(.2,.8,.3,1);
  }
  .overlay.show .sheet { transform: none; }
  .sheet-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .sheet-label {
    font-size: 11px; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase;
    color: var(--muted);
  }
  .sheet-close {
    background: none; border: none; cursor: pointer; color: var(--muted);
    font-size: 13px; padding: 0;
  }
  .sheet-close:hover { color: var(--green); }
  .sheet h2 {
    font-size: 26px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.15;
    margin: 14px 0 6px;
  }
  .sheet-reward {
    font-size: 26px; font-weight: 700; letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums; margin-bottom: 26px;
    color: var(--green);
  }
  .sheet-grid {
    display: grid; grid-template-columns: repeat(4, 1fr);
    border-top: 1px solid var(--hairline); border-bottom: 1px solid var(--hairline);
    padding: 18px 0; margin-bottom: 26px; gap: 12px;
  }
  .sheet-grid .v { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .sheet-grid .v.warn-v { color: var(--red); }
  .sheet-grid .l { font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); margin-top: 3px; }
  .sheet h4 {
    font-size: 11px; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase;
    color: var(--muted); margin: 26px 0 12px;
  }
  .sheet-flags { color: var(--red); font-size: 13px; }
  .crit { font-size: 14px; }
  .crit li {
    list-style: none; padding: 9px 0; border-bottom: 1px solid var(--hairline-soft);
    display: flex; gap: 12px;
  }
  .crit li:last-child { border-bottom: none; }
  .crit .n { color: var(--faint); font-variant-numeric: tabular-nums; flex: none; }
  .crit .opt-tag { color: var(--muted); }
  .desc { font-size: 14px; color: var(--text); opacity: .8; white-space: pre-wrap; line-height: 1.6; }
  .sheet-actions { display: flex; gap: 12px; margin-top: 34px; }
  .btn {
    flex: 1; text-align: center; cursor: pointer;
    background: var(--green); color: #fff;
    font-size: 14px; font-weight: 600; padding: 13px; border-radius: 999px;
    border: 1px solid var(--green); transition: opacity .15s ease;
  }
  .btn:hover { opacity: .85; }
  .btn-line {
    background: none; color: var(--text); border: 1px solid var(--hairline);
    font-size: 14px; font-weight: 500; padding: 13px 22px; border-radius: 999px; cursor: pointer;
    transition: border-color .2s ease, color .2s ease;
  }
  .btn-line:hover { border-color: var(--green); color: var(--green); }

  @media (max-width: 640px) {
    .stats { grid-template-columns: repeat(2, 1fr); }
    .hero { padding: 64px 0 48px; }
    .row-title { white-space: normal; }
    .row-meta { white-space: normal; }
    .sheet { padding: 28px; }
    .sheet-grid { grid-template-columns: repeat(2, 1fr); }
    .toolbar { top: 56px; }
  }
</style>
</head>
<body>

<nav class="nav">
  <div class="nav-inner">
    <span class="brand">baghunter</span>
    <span class="nav-status" id="status">connecting</span>
    <div class="nav-right">
      <a class="text-btn" href="https://x.com/baghunterfun" target="_blank" rel="noopener">@baghunterfun ↗</a>
      <button class="text-btn" id="themeBtn">appearance</button>
    </div>
  </div>
</nav>

<div class="wrap">

  <header class="hero">
    <div class="sec-label">.001 — radar</div>
    <h1>every bounty<br>has a price tag.<br><span class="dim">find the easy ones.</span></h1>
    <p>live ranking of every open pump.fun GO bounty by reward, competition and estimated effort. updated every five minutes.</p>
  </header>

  <section class="stats">
    <div class="stat"><div class="v" id="s-unclaimed" style="color:var(--green)">—</div><div class="l">unclaimed</div></div>
    <div class="stat"><div class="v" id="s-open">—</div><div class="l">open bounties</div></div>
    <div class="stat"><div class="v" id="s-paid">—</div><div class="l">paid out</div></div>
    <div class="stat"><div class="v" id="s-subs">—</div><div class="l">submissions</div></div>
  </section>

  <div style="height:56px"></div>
  <div class="sec-label">.002 — bounties</div>

  <div class="toolbar">
    <div class="presets" id="preset">
      <button data-p="best" class="active">best</button>
      <button data-p="easy">easy</button>
      <button data-p="big">big money</button>
      <button data-p="virgin">untouched</button>
      <button data-p="soon">ending soon</button>
    </div>
    <div class="spacer"></div>
    <div class="search"><input id="q" type="text" placeholder="search — press /" autocomplete="off"></div>
    <span class="count" id="count"></span>
  </div>

  <div class="cats" id="cats"></div>

  <div class="subfilters">
    <label>max effort <input type="range" id="eff" min="1" max="10" value="10" step="0.5"> <span class="val" id="effv">10</span></label>
    <label><input type="checkbox" id="hideflag"> hide risky</label>
  </div>

  <div id="loadingState" class="loading"><div class="bar"></div>fetching live bounties</div>
  <div id="list"></div>
  <div class="empty" id="empty" style="display:none">nothing matches.</div>
  <button class="more" id="more" style="display:none">show more</button>

  <footer class="footer">
    <span>score = reward ÷ (submissions + 1) ÷ effort</span>
    <span>risky bounties down-weighted</span>
    <a href="https://pump.fun/go/bounties" target="_blank" rel="noopener">pump.fun/go ↗</a>
    <a href="https://x.com/baghunterfun" target="_blank" rel="noopener">@baghunterfun ↗</a>
  </footer>

</div>

<button class="to-top" id="toTop" title="back to top">↑</button>

<div class="overlay" id="overlay">
  <div class="sheet" id="sheet"></div>
</div>

<script>
var DATA = [];
var PAGE = 40;
var shown = PAGE;
var state = { q: "", eff: 10, hideflag: false, preset: "best", cat: null };
var REFRESH_INTERVAL = 5 * 60 * 1000;

var CATS = [
  ["social", /\\b(tweet|twitter|post|repost|retweet|reply|comment|follow|tag|share|x account|thread|shill)\\b/i],
  ["video", /\\b(video|film|record|footage|stream|tiktok|youtube|clip|vlog|livestream)\\b/i],
  ["irl", /\\b(irl|in person|public|street|city|wear|attend|visit|travel|march|parade|restaurant|store|homeless|stranger|outside)\\b/i],
  ["art & memes", /\\b(meme|draw|drawing|art|design|logo|paint|mural|sketch|animation|banner)\\b/i],
  ["gaming", /\\b(game|play|level|beat|score|speedrun|minecraft|fortnite|1v1)\\b/i],
  ["build", /\\b(build|develop|code|app|website|bot|tool|api|script)\\b/i]
];
function categorize(t) {
  var text = t.title + " " + t.body;
  for (var i = 0; i < CATS.length; i++) if (CATS[i][1].test(text)) return CATS[i][0];
  return "other";
}

function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function usd(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
function pad(n) { return String(n).padStart(3, "0"); }
function daysLabel(d) {
  if (d < 1) return Math.max(1, Math.round(d * 24)) + "h left";
  return Math.round(d) + "d left";
}

function updateStats(stats, count) {
  $("s-unclaimed").textContent = usd(stats.unclaimedRewardTotalUsd);
  $("s-open").textContent = count;
  $("s-paid").textContent = usd(stats.paidOutTotalUsd);
  $("s-subs").textContent = stats.submissionCount.toLocaleString("en-US");
}

function filtered() {
  var rows = DATA.filter(function (t) {
    if (t.effort > state.eff) return false;
    if (state.hideflag && t.flags.length) return false;
    if (state.cat && t.cat !== state.cat) return false;
    if (state.q && (t.title + " " + t.body).toLowerCase().indexOf(state.q) === -1) return false;
    return true;
  });
  var p = state.preset;
  if (p === "easy") {
    rows = rows.filter(function (t) { return t.effort <= 3.5; });
    rows.sort(function (a, b) { return b.score - a.score; });
  } else if (p === "big") {
    rows.sort(function (a, b) { return b.reward - a.reward; });
  } else if (p === "virgin") {
    rows = rows.filter(function (t) { return t.submissions === 0; });
    rows.sort(function (a, b) { return b.reward - a.reward; });
  } else if (p === "soon") {
    rows = rows.filter(function (t) { return t.daysLeft <= 3; });
    rows.sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  } else {
    rows.sort(function (a, b) { return b.score - a.score; });
  }
  return rows;
}

function rowHtml(t, i) {
  var meta = [
    t.cat,
    "score " + Math.round(t.score),
    "ev " + usd(t.ev),
    t.submissions + (t.submissions === 1 ? " submission" : " submissions"),
    '<span class="' + (t.daysLeft <= 2 ? "hot" : "") + '">' + daysLabel(t.daysLeft) + "</span>",
    "effort " + t.effort + "/10"
  ];
  if (t.flags.length) meta.push('<span class="warn">' + esc(t.flags[0].toLowerCase()) + "</span>");
  return (
    '<div class="row" style="animation-delay:' + Math.min(i % PAGE, 14) * 0.02 + 's" onclick="openSheet(\\'' + t.taskId + '\\')">' +
      '<span class="idx">' + pad(i + 1) + "</span>" +
      '<div class="row-main">' +
        '<div class="row-title">' + esc(t.title) + "</div>" +
        '<div class="row-meta">' + meta.join(" &nbsp;·&nbsp; ") + "</div>" +
      "</div>" +
      '<div class="row-right">' +
        '<div class="row-reward">' + usd(t.reward) + "</div>" +
      "</div>" +
    "</div>"
  );
}

function render() {
  var rows = filtered();
  $("count").textContent = rows.length;
  $("empty").style.display = rows.length ? "none" : "block";
  $("list").innerHTML = rows.slice(0, shown).map(rowHtml).join("");
  $("more").style.display = rows.length > shown ? "block" : "none";
}

function renderCats() {
  var counts = {};
  DATA.forEach(function (t) { counts[t.cat] = (counts[t.cat] || 0) + 1; });
  var names = CATS.map(function (c) { return c[0]; }).concat(["other"]);
  var html = '<button class="' + (state.cat === null ? "active" : "") + '" data-cat="">all</button>';
  names.forEach(function (n) {
    if (!counts[n]) return;
    html +=
      '<button class="' + (state.cat === n ? "active" : "") + '" data-cat="' + n + '">' +
      n + '<span class="c">' + counts[n] + "</span></button>";
  });
  $("cats").innerHTML = html;
  $("cats").querySelectorAll("button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.cat = this.dataset.cat || null;
      shown = PAGE;
      renderCats();
      render();
    });
  });
}

window.openSheet = function (id) {
  var t = null;
  for (var i = 0; i < DATA.length; i++) if (DATA[i].taskId === id) { t = DATA[i]; break; }
  if (!t) return;
  var crit = t.criteria.map(function (c, i) {
    var req = c.indexOf("[req]") === 0;
    return (
      '<li><span class="n">' + pad(i + 1) + "</span><span>" +
      esc(c.replace(/^\\[(req|opt)\\] /, "")) +
      (req ? "" : ' <span class="opt-tag">— optional</span>') +
      "</span></li>"
    );
  }).join("");
  var flags = t.flags.length
    ? "<h4>warnings</h4><div class=\\"sheet-flags\\">" + t.flags.map(function (f) { return esc(f.toLowerCase()); }).join(" · ") + "</div>"
    : "";
  $("sheet").innerHTML =
    '<div class="sheet-top"><span class="sheet-label">bounty</span><button class="sheet-close" onclick="closeSheet()">close</button></div>' +
    "<h2>" + esc(t.title) + "</h2>" +
    '<div class="sheet-reward">' + usd(t.reward) + "</div>" +
    '<div class="sheet-grid">' +
      '<div><div class="v">' + Math.round(t.score) + '</div><div class="l">score</div></div>' +
      '<div><div class="v">' + usd(t.ev) + '</div><div class="l">expected</div></div>' +
      '<div><div class="v">' + t.effort + '/10</div><div class="l">effort</div></div>' +
      '<div><div class="v">' + t.submissions + '</div><div class="l">submissions</div></div>' +
    "</div>" +
    flags +
    "<h4>requirements</h4><ul class=\\"crit\\">" + (crit || "<li>none listed</li>") + "</ul>" +
    "<h4>description</h4>" +
    '<p class="desc">' + esc(t.body) + "</p>" +
    '<div class="sheet-actions">' +
      '<a class="btn" href="' + esc(t.url) + '" target="_blank" rel="noopener">view on pump.fun</a>' +
      '<button class="btn-line" onclick="navigator.clipboard.writeText(\\'' + esc(t.url) + '\\');this.textContent=\\'copied\\'">copy link</button>' +
    "</div>";
  $("overlay").classList.add("show");
  document.body.style.overflow = "hidden";
};
window.closeSheet = function () {
  $("overlay").classList.remove("show");
  document.body.style.overflow = "";
};
$("overlay").addEventListener("click", function (e) { if (e.target === this) closeSheet(); });
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { closeSheet(); $("q").blur(); }
  if (e.key === "/" && document.activeElement !== $("q")) {
    e.preventDefault();
    $("q").focus();
    $("q").select();
  }
});

var toTop = $("toTop");
window.addEventListener("scroll", function () {
  toTop.classList.toggle("show", window.scrollY > 700);
}, { passive: true });
toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });

$("q").addEventListener("input", function () { state.q = this.value.toLowerCase(); shown = PAGE; render(); });
$("eff").addEventListener("input", function () { state.eff = parseFloat(this.value); $("effv").textContent = this.value; shown = PAGE; render(); });
$("hideflag").addEventListener("change", function () { state.hideflag = this.checked; shown = PAGE; render(); });
$("more").addEventListener("click", function () { shown += PAGE; render(); });
document.querySelectorAll("#preset button").forEach(function (b) {
  b.addEventListener("click", function () {
    document.querySelectorAll("#preset button").forEach(function (x) { x.classList.remove("active"); });
    this.classList.add("active");
    state.preset = this.dataset.p;
    shown = PAGE;
    render();
  });
});

if (localStorage.getItem("theme") === "dark" || (!localStorage.getItem("theme") && matchMedia("(prefers-color-scheme: dark)").matches)) {
  document.documentElement.classList.add("dark");
}
$("themeBtn").addEventListener("click", function () {
  var dark = document.documentElement.classList.toggle("dark");
  localStorage.setItem("theme", dark ? "dark" : "light");
});

async function fetchData() {
  try {
    $("status").textContent = "updating";
    var res = await fetch("/api/bounties");
    var json = await res.json();
    DATA = json.ranked;
    DATA.forEach(function (t) { t.cat = categorize(t); });
    updateStats(json.stats, json.count);
    $("loadingState").style.display = "none";
    renderCats();
    render();
    var d = new Date(json.scraped_at);
    $("status").textContent = "live — updated " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    console.error(e);
    $("status").textContent = "offline";
    $("loadingState").innerHTML = "failed to load — is the server running? (node server.js)";
  }
}

fetchData();
setInterval(fetchData, REFRESH_INTERVAL);
</script>
</body>
</html>`;

const path = require("path");
const outDir = path.join(__dirname, "public");
if (!require("fs").existsSync(outDir)) require("fs").mkdirSync(outDir);
fs.writeFileSync(path.join(outDir, "index.html"), html);
fs.writeFileSync("index.html", html); // also keep root copy for local server
console.log("index.html built → public/index.html + index.html");
