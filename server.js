const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const PORT = 3000;
const BASE = "https://livestream-api.pump.fun/bounties";
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

let cache = { data: null, ts: 0 };

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => {
        try { resolve(JSON.parse(d)); }
        catch (e) { reject(new Error("Parse error: " + d.substring(0, 200))); }
      });
    }).on("error", reject);
  });
}

async function getAllTasks(phase) {
  const tasks = [];
  let cursor = null;
  let page = 0;
  do {
    const url =
      `${BASE}/v2/tasks?phase=${encodeURIComponent(phase)}&sort=rewardTotalUsd&order=desc&limit=100` +
      (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
    const res = await fetch(url);
    const items = res.items || [];
    tasks.push(...items);
    cursor = res.nextCursor || null;
    page++;
    if (items.length === 0) break;
  } while (cursor && page < 50);
  return tasks;
}

// ── Scoring (mirrors analyze.js) ───────────────────────────────────────
const EASY = [
  [/\b(simple|easy|quick|anyone can)\b/i, -1.5],
  [/\b(tweet|post on x|repost|retweet|comment|reply|like and|follow)\b/i, -2],
  [/\b(screenshot|screen shot)\b/i, -2],
  [/\b(meme|drawing|draw|sketch|doodle|fan ?art)\b/i, -1.5],
  [/\b(photo|picture|selfie)\b/i, -1],
  [/\b(say|recite|read out|shout)\b/i, -1],
  [/\b(30 seconds|1 minute|one minute|short video|short clip)\b/i, -1],
];
const HARD = [
  [/\b(interview|journalist|reporter)\b/i, 3],
  [/\b(viral|trending)\b/i, 2],
  [/\b([0-9][0-9,.]*\s*(k|thousand|m|million)?\s*(views|likes|followers|impressions|retweets))\b/i, 3],
  [/\b(travel|fly to|go to|visit|in person|irl|on location|attend)\b/i, 2.5],
  [/\b(times square|new york|london|tokyo|dubai|paris|los angeles|miami)\b/i, 2],
  [/\b(tattoo|piercing|shave|dye your hair|head ?shave)\b/i, 4],
  [/\b(stream for|hours straight|marathon|24 hours|all day)\b/i, 2.5],
  [/\b(build|develop|code|app|website|bot|tool)\b/i, 2],
  [/\b(celebrity|famous|influencer|verified account)\b/i, 3],
  [/\b(eat|drink|swallow|chug)\b/i, 1.5],
  [/\b(first person|first to|race)\b/i, 1],
  [/\b(billboard|banner|airplane|skywriting)\b/i, 3],
  [/\b(costume|mascot|suit)\b/i, 1],
  [/\b(public|stranger|street)\b/i, 1],
];
const RISK = [
  [/\b(tattoo|piercing|brand(ing)?)\b/i, "PERMANENT BODY MOD"],
  [/\b(killer|death|dead body|grave|funeral|murder)\b/i, "MORBID/SENSITIVE"],
  [/\b(naked|nude|strip|nsfw|onlyfans)\b/i, "NSFW"],
  [/\b(trespass|break in|illegal|steal|vandal)\b/i, "POSSIBLY ILLEGAL"],
  [/\b(eat|swallow|chug|drink.*(bottle|gallon)|insect|bug|worm)\b/i, "PHYSICAL/HEALTH"],
  [/\b(fight|punch|slap|hit)\b/i, "VIOLENCE"],
  [/\b(prank|harass|confront|stranger)\b/i, "HARASSMENT RISK"],
  [/\b(dox|address|personal info|phone number)\b/i, "PRIVACY"],
];

function score(t, now) {
  const text = `${t.title} ${t.bodyMarkdown} ${(t.criteria || []).map((c) => c.text).join(" ")}`;
  let effort = 4;
  const reasons = [];
  for (const [re, d] of EASY) { const m = text.match(re); if (m) { effort += d; reasons.push("easy: " + m[0].toLowerCase()); } }
  for (const [re, d] of HARD) { const m = text.match(re); if (m) { effort += d; reasons.push("hard: " + m[0].toLowerCase()); } }
  const reqC = (t.criteria || []).filter((c) => c.required).length;
  effort += Math.max(0, reqC - 2) * 0.5;
  if (/\bvideo|footage|film|record\b/i.test(text)) effort += 1;
  effort = Math.min(10, Math.max(1, effort));

  const flags = [];
  if (t.isNsfw) flags.push("NSFW");
  for (const [re, label] of RISK) if (re.test(text) && !flags.includes(label)) flags.push(label);

  const reward = t.rewardTotalUsd || 0;
  const submissions = t.counts?.submissionCount ?? 0;
  const daysLeft = (new Date(t.expiresAt) - now) / 86400000;
  const ev = reward / (submissions + 1);
  let sc = ev / effort;
  if (daysLeft < 0.5) sc *= 0.3;
  if (flags.length) sc *= 0.5;

  return {
    taskId: t.taskId,
    title: t.title,
    url: `https://pump.fun/go/${t.taskId}`,
    reward: Math.round(reward * 100) / 100,
    submissions,
    effort: Math.round(effort * 10) / 10,
    effortReasons: reasons,
    flags,
    daysLeft: Math.round(daysLeft * 10) / 10,
    ev: Math.round(ev * 100) / 100,
    score: Math.round(sc * 100) / 100,
    criteria: (t.criteria || []).map((c) => (c.required ? "[req] " : "[opt] ") + c.text),
    body: (t.bodyMarkdown || "").substring(0, 400),
  };
}

async function getData() {
  if (cache.data && Date.now() - cache.ts < CACHE_TTL) return cache.data;
  console.log(`[${new Date().toISOString()}] Fetching fresh data from pump.fun...`);
  const [stats, openTasks] = await Promise.all([
    fetch(`${BASE}/v2/stats`),
    getAllTasks("OPEN"),
  ]);
  const now = new Date();
  const ranked = openTasks
    .filter((t) => new Date(t.expiresAt) > now)
    .map((t) => score(t, now))
    .sort((a, b) => b.score - a.score);
  const result = { stats, ranked, scraped_at: now.toISOString(), count: ranked.length };
  cache = { data: result, ts: Date.now() };
  console.log(`  -> ${ranked.length} bounties scored, cached for ${CACHE_TTL / 1000}s`);
  return result;
}

// ── HTTP server ────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/api/bounties") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json");
    try {
      const data = await getData();
      res.end(JSON.stringify(data));
    } catch (e) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // Serve static files
  let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
  filePath = path.join(__dirname, filePath);
  const ext = path.extname(filePath);
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
  try {
    const content = fs.readFileSync(filePath);
    res.setHeader("Content-Type", types[ext] || "application/octet-stream");
    res.end(content);
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
});

server.listen(PORT, () => {
  console.log(`\n  GO Hunter live at http://localhost:${PORT}\n`);
  console.log(`  API endpoint:     http://localhost:${PORT}/api/bounties`);
  console.log(`  Cache TTL:        ${CACHE_TTL / 1000}s — auto-refreshes from pump.fun\n`);
});
