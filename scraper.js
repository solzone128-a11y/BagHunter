const https = require("https");
const fs = require("fs");

const BASE = "https://livestream-api.pump.fun/bounties";

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`Failed to parse JSON from ${url}: ${data.substring(0, 200)}`));
        }
      });
    }).on("error", reject);
  });
}

// Cursor-paginate through every task matching the phase filter
async function getAllTasks(phase) {
  const tasks = [];
  let cursor = null;
  let page = 0;
  do {
    const url =
      `${BASE}/v2/tasks?phase=${encodeURIComponent(phase)}&sort=rewardTotalUsd&order=desc&limit=100` +
      (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
    const res = await get(url);
    const items = res.items || [];
    tasks.push(...items);
    cursor = res.nextCursor || null;
    page++;
    process.stdout.write(`\r  fetched ${tasks.length} tasks (page ${page})...`);
    if (items.length === 0) break;
  } while (cursor && page < 50);
  process.stdout.write("\n");
  return tasks;
}

async function scrape() {
  console.log("Fetching pump.fun GO bounty data...\n");

  const [stats, submissionsCount, topEarners, topSpenders] = await Promise.all([
    get(`${BASE}/v2/stats`),
    get(`${BASE}/v2/submissions/count`),
    get(`${BASE}/v2/top-earners?limit=50`),
    get(`${BASE}/v2/top-spenders?limit=50`),
  ]);

  console.log("Paginating all OPEN bounties:");
  const openTasks = await getAllTasks("OPEN");

  const output = {
    scraped_at: new Date().toISOString(),
    stats,
    submissions_count: submissionsCount,
    open_tasks: openTasks,
    top_earners: topEarners,
    top_spenders: topSpenders,
  };

  fs.writeFileSync("bounties.json", JSON.stringify(output, null, 2));

  console.log("=== STATS ===");
  console.log(`Live bounties:        ${stats.liveCount}`);
  console.log(`Unclaimed rewards:    $${Math.round(stats.unclaimedRewardTotalUsd).toLocaleString()}`);
  console.log(`Total paid out:       $${Math.round(stats.paidOutTotalUsd).toLocaleString()}`);
  console.log(`Submissions (live):   ${stats.submissionCount}`);
  console.log(`Open tasks scraped:   ${openTasks.length}`);
  console.log(`\nFull data saved to bounties.json — run "node analyze.js" to rank them.`);
}

scrape().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
