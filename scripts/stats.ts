// Prints a summary of the usage statistics in the D1 database. Run `bun run stats` for the live site, or
// `bun run stats --local` for the database that `wrangler pages dev` uses. See docs/guides/ANALYTICS.md. It runs
// under Bun, because Node cannot run the enums it imports.
import { spawnSync } from "node:child_process";
import { DailyMetaKey, dailyMetaKey, utcDay } from "../server/db/metaKeys.ts";
import { escapeControlCharacters } from "../src/contact/controlCharacters.ts";
import { AnalyticsEventName } from "../src/types/Analytics.ts";

// Wrangler resolves the binding to the database named in wrangler.toml.
const database = "DB";

// The server stores each tune under its name in the playlist at the time, so a tune renamed by a playlist refresh is
// shown under the name most of its events carry. The totals view regroups every row it reads each time it is read,
// and D1 bills every row read, so each report reads it once: `tune` holds one row per item, label and source, and both
// the name and the totals come from it.
function tuneReport(name: AnalyticsEventName, columns: string, order: string): string {
	return `WITH tune AS MATERIALIZED (
		SELECT item, label, detail, SUM(events) AS events, SUM(value_sum) AS value_sum FROM totals WHERE name = '${name}' GROUP BY item, label, detail
	), named AS (
		SELECT item, label, ROW_NUMBER() OVER (PARTITION BY item ORDER BY SUM(events) DESC, label) AS rank FROM tune GROUP BY item, label
	)
	SELECT named.label AS tune, ${columns} FROM tune JOIN named ON named.item = tune.item AND named.rank = 1 GROUP BY tune.item ORDER BY ${order} DESC`;
}

const today = utcDay(Date.now());

const reports: readonly (readonly [title: string, query: string])[] = [
	// A gap between the latest event and now, or a count stuck at the budget, means events are being lost. The latest
	// event is found by its id, so it costs one row read rather than a scan.
	["Today (UTC)", `SELECT COALESCE((SELECT value FROM meta WHERE key = '${dailyMetaKey(DailyMetaKey.StoredRows, today)}'), 0) AS stored_rows, (SELECT at FROM events ORDER BY id DESC LIMIT 1) AS latest_event`],
	["Contact messages (read them with `bun run messages`)", "SELECT COUNT(*) AS unread FROM contact_messages WHERE read = 0"],
	["Forest starts, last 30 days", `SELECT day, SUM(events) AS starts FROM totals WHERE name = '${AnalyticsEventName.ExperienceStart}' AND day >= date('now', '-29 days') GROUP BY day ORDER BY day`],
	["Unique visitors, last 30 days", "SELECT day, SUM(visitors) AS visitors FROM visitor_totals WHERE day >= date('now', '-29 days') GROUP BY day ORDER BY day"],
	["Visitor-days by country, last 30 days (top 15)", "SELECT country, SUM(visitors) AS visitor_days FROM visitor_totals WHERE day >= date('now', '-29 days') GROUP BY country ORDER BY visitor_days DESC LIMIT 15"],
	["Forest starts by renderer, all time", `SELECT renderer, SUM(events) AS starts FROM totals WHERE name = '${AnalyticsEventName.ExperienceStart}' GROUP BY renderer ORDER BY starts DESC`],
	["Forest starts by country, all time (top 15)", `SELECT country, SUM(events) AS starts FROM totals WHERE name = '${AnalyticsEventName.ExperienceStart}' GROUP BY country ORDER BY starts DESC LIMIT 15`],
	["Sessions, last 365 days", `SELECT COUNT(*) AS sessions, ROUND(AVG(value)) AS average_seconds, (SELECT value FROM events WHERE name = '${AnalyticsEventName.SessionEnd}' ORDER BY value LIMIT 1 OFFSET (SELECT (COUNT(*) - 1) / 2 FROM events WHERE name = '${AnalyticsEventName.SessionEnd}')) AS median_seconds, ROUND(AVG(count), 1) AS average_discoveries FROM events WHERE name = '${AnalyticsEventName.SessionEnd}'`],
	["Loading, all time", `SELECT detail AS outcome, SUM(events) AS loads, ROUND(SUM(value_sum) / SUM(events)) AS average_ms FROM totals WHERE name = '${AnalyticsEventName.Loaded}' GROUP BY detail`],
	["Discoveries revealed, all time", `SELECT item AS discovery, SUM(events) AS reveals FROM totals WHERE name = '${AnalyticsEventName.DiscoveryRevealed}' GROUP BY item ORDER BY reveals DESC`],
	["Tunes listened to, all time", tuneReport(AnalyticsEventName.TuneListened, "GROUP_CONCAT(DISTINCT tune.detail) AS source, SUM(tune.events) AS plays, ROUND(SUM(tune.value_sum) / 60, 1) AS minutes", "minutes")],
	["Tunes found, all time", tuneReport(AnalyticsEventName.TuneFound, "SUM(tune.events) AS found", "found")],
	["Quality steps down or up, all time", `SELECT item AS from_quality, quality AS to_quality, SUM(events) AS changes FROM totals WHERE name = '${AnalyticsEventName.QualityChanged}' GROUP BY item, quality ORDER BY changes DESC`],
	["Errors, last 365 days (top 20)", `SELECT item AS error, detail AS message, COUNT(*) AS times, MAX(day) AS last_seen FROM events WHERE name = '${AnalyticsEventName.Error}' GROUP BY item, detail ORDER BY times DESC LIMIT 20`],
];

const where = process.argv.includes("--local") ? "--local" : "--remote";
const command = reports.map(([, query]) => query).join(";\n");
const result = spawnSync(process.execPath, ["x", "wrangler", "d1", "execute", database, where, "--json", "--command", command], { encoding: "utf8" });
if (result.error || result.status !== 0) {
	console.error(result.error?.message ?? `${result.stdout}${result.stderr}`);
	process.exit(1);
}

type Row = Record<string, unknown>;

interface ResultSet {
	results?: Row[];
	meta?: { rows_read?: number };
}

// Error details are written by visitors' browsers, so their control characters are escaped before the terminal sees them.
function printable(row: Row): Row {
	return Object.fromEntries(Object.entries(row).map(([column, value]) => [column, typeof value === "string" ? escapeControlCharacters(value) : value]));
}

const sets = JSON.parse(result.stdout) as ResultSet[];
reports.forEach(([title], index) => {
	console.log(`\n${title}`);
	const rows = sets[index]?.results ?? [];
	if (rows.length === 0)
		console.log("  (nothing recorded yet)");
	else
		console.table(rows.map(printable));
});

// D1 bills reads per row and refuses queries for the rest of the day once the allowance is used.
// The local database does not count rows.
const counts = sets.map((set) => set.meta?.rows_read).filter((count) => count !== undefined);
if (counts.length > 0)
	console.log(`\nRows read by this report: ${counts.reduce((sum, count) => sum + count, 0)}`);
else
	console.log("\nRows read by this report: not reported");
