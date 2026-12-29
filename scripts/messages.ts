// Lists and manages the messages sent from the contact page, and switches the email alerts. Run `bun run messages` for
// the live site, or add `--local` for the database that `wrangler pages dev` uses. See docs/guides/CONTACT.md. It runs
// under Bun, because Node cannot run the enums it imports.
import { spawnSync } from "node:child_process";
import { escapeControlCharacters } from "../src/contact/controlCharacters.ts";
import { AlertState, ContactSetting } from "../src/types/Contact.ts";

// Wrangler resolves the binding to the database named in wrangler.toml.
const database = "DB";
const flags = new Set(["--local", "--all"]);

const where = process.argv.includes("--local") ? "--local" : "--remote";
const showAll = process.argv.includes("--all");
const [command, argument] = process.argv.slice(2).filter((arg) => !flags.has(arg));

const usage = `Usage:
  bun run messages                 List unread messages and show whether alerts are on
  bun run messages --all           List every message
  bun run messages read <number>   Mark a message as read
  bun run messages delete <number> Delete a message
  bun run messages alerts on|off   Switch the email alerts
Add --local to use the database that \`wrangler pages dev\` uses.`;

const alertQuery = `SELECT COALESCE((SELECT value FROM contact_settings WHERE key = '${ContactSetting.Alerts}'), '${AlertState.Off}') AS alerts`;

interface MessageRow {
	id: number;
	at: string;
	country: string | null;
	reply_to: string | null;
	message: string;
	read: number;
}

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

function execute(sql: string): unknown[][] {
	const result = spawnSync(process.execPath, ["x", "wrangler", "d1", "execute", database, where, "--json", "--command", sql], { encoding: "utf8" });
	if (result.error || result.status !== 0)
		fail(result.error?.message ?? `${result.stdout}${result.stderr}`);
	return (JSON.parse(result.stdout) as { results?: unknown[] }[]).map((set) => set.results ?? []);
}

function messageNumber(text: string | undefined): number {
	const id = Number(text);
	if (!Number.isInteger(id) || id < 1)
		fail("Give the message's number, as `bun run messages` lists it.");
	return id;
}

// The schema refuses control characters, and escaping them again here keeps an older or hand-inserted row from acting on
// the terminal.
function printMessage(row: MessageRow): void {
	const details = [`#${row.id}`, row.at, row.country, row.read ? "(read)" : null].filter(Boolean);
	console.log(`\n${details.join("  ")}`);
	if (row.reply_to)
		console.log(`Reply to: ${escapeControlCharacters(row.reply_to)}`);
	console.log(escapeControlCharacters(row.message));
}

function list(): void {
	const filter = showAll ? "" : "WHERE read = 0";
	const [messages, [setting]] = execute(`SELECT id, at, country, reply_to, message, read FROM contact_messages ${filter} ORDER BY id; ${alertQuery}`) as [MessageRow[], { alerts: AlertState }[]];
	if (messages.length === 0)
		console.log(showAll ? "No messages." : "No unread messages.");
	messages.forEach(printMessage);
	console.log(`\nEmail alerts are ${setting?.alerts ?? AlertState.Off}.`);
}

function changeMessage(sql: string, id: number, done: string): void {
	const [, [changed]] = execute(`${sql.replace("?", String(id))}; SELECT changes() AS rows`) as [unknown[], { rows: number }[]];
	console.log(changed?.rows ? done : `There is no message #${id}.`);
}

function switchAlerts(state: string | undefined): void {
	if (state !== AlertState.On && state !== AlertState.Off)
		fail(usage);
	execute(`INSERT INTO contact_settings (key, value) VALUES ('${ContactSetting.Alerts}', '${state}')
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
	console.log(`Email alerts are ${state}.`);
}

switch (command) {
	case undefined:
		list();
		break;
	case "read": {
		const id = messageNumber(argument);
		changeMessage("UPDATE contact_messages SET read = 1 WHERE id = ?", id, `Message #${id} is marked as read.`);
		break;
	}
	case "delete": {
		const id = messageNumber(argument);
		changeMessage("DELETE FROM contact_messages WHERE id = ?", id, `Message #${id} is deleted.`);
		break;
	}
	case "alerts":
		switchAlerts(argument);
		break;
	default:
		fail(usage);
}
