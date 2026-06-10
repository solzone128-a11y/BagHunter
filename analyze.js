// Ranks pump.fun GO bounties by "easy money" score:
// expected value (reward vs competition) divided by estimated effort,
// with risk flags for dangerous/sketchy tasks.
// Usage: node analyze.js [--top N] [--max-effort N] [--min-reward N]

const fs = require("fs");

const args = process.argv.slice(2);
function argVal(name, def) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : def;
}
const TOP_N = argVal("--top", 25);
const MAX_EFFORT = argVal("--max-effort", 10);
const MIN_REWARD = argVal("--min-reward", 0);

const data = JSON.parse(fs.readFileSync("bounties.json", "utf8"));
const tasks = data.open_tasks.items || data.open_tasks;
const now = new Date(data.scraped_at || Date.now());

// --- effort heuristics -------------------------------------------------
const EASY_PATTERNS = [
  [/\b(simple|easy|quick|anyone can)\b/i, -1.5],
  [/\b(tweet|post on x|repost|retweet|comment|reply|like and|follow)\b/i, -2],
  [/\b(screenshot|screen shot)\b/i, -2],
  [/\b(meme|drawing|draw|sketch|doodle|fan ?art)\b/i, -1.5],
  [/\b(photo|picture|selfie)\b/i, -1],
  [/\b(say|recite|read out|shout)\b/i, -1],
  [/\b(30 seconds|1 minute|one minute|short video|short clip)\b/i, -1],
];
const HARD_PATTERNS = [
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
const RISK_PATTERNS = [
  [/\b(tattoo|piercing|brand(ing)?)\b/i, "PERMANENT BODY MOD"],
  [/\b(killer|death|dead body|grave|funeral|murder)\b/i, "MORBID/SENSITIVE"],
  [/\b(naked|nude|strip|nsfw|onlyfans)\b/i, "NSFW"],
  [/\b(trespass|break in|illegal|steal|vandal)\b/i, "POSSIBLY ILLEGAL"],
  [/\b(eat|swallow|chug|drink.*(bottle|gallon)|insect|bug|worm)\b/i, "PHYSICAL/HEALTH"],
  [/\b(fight|punch|slap|hit)\b/i, "VIOLENCE"],
  [/\b(prank|harass|confront|stranger)\b/i, "HARASSMENT RISK"],
  [/\b(dox|address|personal info|phone number)\b/i, "PRIVACY"],
];

function estimateEffort(task) {
  const text = `${task.title} ${task.bodyMarkdown} ${(task.criteria || [])
    .map((c) => c.text)
    .join(" ")}`;
  let effort = 4; // baseline
  const reasons = [];
  for (const [re, delta] of EASY_PATTERNS) {
    const m = text.match(re);
    if (m) {
      effort += delta;
      reasons.push(`easy: "${m[0].toLowerCase()}"`);
    }
  }
  for (const [re, delta] of HARD_PATTERNS) {
    const m = text.match(re);
    if (m) {
      effort += delta;
      reasons.push(`hard: "${m[0].toLowerCase()}"`);
    }
  }
  // more required criteria = more work
  const reqCriteria = (task.criteria || []).filter((c) => c.required).length;
  effort += Math.max(0, reqCriteria - 2) * 0.5;
  // video deliverables take longer than text/images
  if (/\bvideo|footage|film|record\b/i.test(text)) effort += 1;
  return { effort: Math.min(10, Math.max(1, effort)), reasons };
}

function riskFlags(task) {
  const text = `${task.title} ${task.bodyMarkdown} ${(task.criteria || [])
    .map((c) => c.text)
    .join(" ")}`;
  const flags = [];
  if (task.isNsfw) flags.push("NSFW");
  for (const [re, label] of RISK_PATTERNS) {
    if (re.test(text) && !flags.includes(label)) flags.push(label);
  }
  return flags;
}

// --- scoring ------------------------------------------------------------
// the scrape already queries phase=OPEN; the internal status field uses a
// different vocabulary, so only filter on expiry here
const scored = tasks
  .filter((t) => new Date(t.expiresAt) > now)
  .filter((t) => (t.rewardTotalUsd || 0) >= MIN_REWARD)
  .map((t) => {
    const reward = t.rewardTotalUsd || 0;
    const submissions = t.counts?.submissionCount ?? 0;
    const { effort, reasons } = estimateEffort(t);
    const flags = riskFlags(t);
    const daysLeft = (new Date(t.expiresAt) - now) / 86400000;
    // expected value: reward diluted by existing competition
    const ev = reward / (submissions + 1);
    let score = ev / effort;
    if (daysLeft < 0.5) score *= 0.3; // about to expire
    if (flags.length) score *= 0.5; // deprioritize risky tasks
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
      score: Math.round(score * 100) / 100,
      criteria: (t.criteria || []).map((c) => (c.required ? "[req] " : "[opt] ") + c.text),
      body: (t.bodyMarkdown || "").substring(0, 400),
    };
  })
  .filter((t) => t.effort <= MAX_EFFORT)
  .sort((a, b) => b.score - a.score);

// --- output -------------------------------------------------------------
console.log(`Analyzed ${scored.length} open, unexpired bounties (scraped ${data.scraped_at})\n`);
console.log(`TOP ${TOP_N} EASY-MONEY BOUNTIES (score = reward / (submissions+1) / effort)\n`);

scored.slice(0, TOP_N).forEach((t, i) => {
  const flagStr = t.flags.length ? `  ⚠ ${t.flags.join(", ")}` : "";
  console.log(`${String(i + 1).padStart(2)}. [$${t.reward}] ${t.title}${flagStr}`);
  console.log(
    `    score ${t.score} | EV $${t.ev} | effort ${t.effort}/10 | ${t.submissions} submissions | ${t.daysLeft}d left`
  );
  console.log(`    ${t.url}\n`);
});

// full markdown report
let md = `# Pump.fun GO — Easy Money Bounty Report\n\nScraped: ${data.scraped_at} • ${scored.length} open bounties analyzed\n\n`;
md += `Score = reward ÷ (submissions + 1) ÷ estimated effort (1–10). Risk-flagged bounties are halved.\n\n`;
md += `| # | Reward | EV | Effort | Subs | Days left | Score | Title | Flags |\n|---|---|---|---|---|---|---|---|---|\n`;
scored.forEach((t, i) => {
  md += `| ${i + 1} | $${t.reward} | $${t.ev} | ${t.effort} | ${t.submissions} | ${t.daysLeft} | ${t.score} | [${t.title.replace(/\|/g, "/")}](${t.url}) | ${t.flags.join(", ")} |\n`;
});
md += `\n## Top ${TOP_N} details\n\n`;
scored.slice(0, TOP_N).forEach((t, i) => {
  md += `### ${i + 1}. ${t.title} — $${t.reward}\n\n`;
  md += `- **Link:** ${t.url}\n- **Score:** ${t.score} (EV $${t.ev}, effort ${t.effort}/10, ${t.submissions} submissions, ${t.daysLeft} days left)\n`;
  if (t.flags.length) md += `- **⚠ Flags:** ${t.flags.join(", ")}\n`;
  if (t.effortReasons.length) md += `- **Effort signals:** ${t.effortReasons.join("; ")}\n`;
  md += `- **Criteria:**\n${t.criteria.map((c) => `  - ${c}`).join("\n")}\n`;
  md += `- **Description:** ${t.body.replace(/\n+/g, " ")}\n\n`;
});

fs.writeFileSync("report.md", md);
fs.writeFileSync("ranked.json", JSON.stringify(scored, null, 2));
console.log(`Full ranked report: report.md (${scored.length} bounties) + ranked.json`);
