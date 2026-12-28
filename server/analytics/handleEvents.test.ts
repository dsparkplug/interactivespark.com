import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyticsLimits } from "../../src/analytics/analyticsLimits";
import { QualityLevel } from "../../src/experience/types/QualityLevel";
import { RendererBackend } from "../../src/experience/types/RendererBackend";
import { AnalyticsEventName } from "../../src/types/Analytics";
import { TrackSource } from "../../src/types/Music";
import { rollUpIfDue } from "../daily/rollUp";
import { createSqliteD1 } from "../test/sqliteD1";
import { handleEvents } from "./handleEvents";
import { dailyRowBudget, reserveStoredRows } from "./rowBudget";

const site = "https://interactivespark.com";
const browser = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36";
const now = Date.UTC(2026, 9, 7, 12, 0, 0);
const context = { renderer: RendererBackend.WebGpu, quality: QualityLevel.High, reducedMotion: false };
const tune = {
	...context,
	name: AnalyticsEventName.TuneListened,
	item: "night-ride",
	detail: TrackSource.File,
	value: 95,
	ago: 60_000,
};

function request(body: unknown, headers: Record<string, string> = {}, address = site): Request {
	return new Request(`${address}/api/events`, {
		method: "POST",
		body: typeof body === "string" ? body : JSON.stringify(body),
		headers: { "Origin": address, "User-Agent": browser, ...headers },
	});
}

describe("handleEvents", () => {
	let db: ReturnType<typeof createSqliteD1>;
	let background: Promise<unknown>[];

	const keep = (time: number): void => {
		background.push(rollUpIfDue(db, time));
	};
	const rows = (): Promise<{ results: Record<string, unknown>[] }> => db.prepare("SELECT * FROM events ORDER BY id").all();

	beforeEach(() => {
		db = createSqliteD1();
		background = [];
	});

	afterEach(async () => {
		await Promise.all(background);
		db.close();
	});

	it("stores each event as a row with its details in their own columns", async () => {
		const response = await handleEvents(request({ events: [tune] }), "AU", db, keep, now);

		expect(response.status).toBe(204);
		expect((await rows()).results).toEqual([expect.objectContaining({
			day: "2026-10-07",
			at: "2026-10-07T11:59:00.000Z",
			name: "tune-listened",
			renderer: "webgpu",
			quality: "high",
			reduced_motion: 0,
			country: "AU",
			item: "night-ride",
			label: "Dave Sparks – Night Ride through the Forest",
			detail: "file",
			value: 95,
			count: null,
		})]);
	});

	it("rejects a beacon from another site", async () => {
		const response = await handleEvents(request({ events: [tune] }, { Origin: "https://elsewhere.example" }), "AU", db, keep, now);

		expect(response.status).toBe(403);
		expect((await rows()).results).toEqual([]);
	});

	it("refuses events sent to the project's pages.dev address rather than the site's domain", async () => {
		const response = await handleEvents(request({ events: [tune] }, {}, "https://interactivespark.pages.dev"), "AU", db, keep, now);

		expect(response.status).toBe(403);
		expect((await rows()).results).toEqual([]);
	});

	it("records events sent to a local preview of the site", async () => {
		const response = await handleEvents(request({ events: [tune] }, {}, "http://localhost:8788"), "AU", db, keep, now);

		expect(response.status).toBe(204);
		expect((await rows()).results).toHaveLength(1);
	});

	it("quietly drops a request from a crawler", async () => {
		const crawler = { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" };
		const response = await handleEvents(request({ events: [tune] }, crawler), "US", db, keep, now);

		expect(response.status).toBe(204);
		expect((await rows()).results).toEqual([]);
	});

	it("rejects a batch that does not match the schema", async () => {
		const response = await handleEvents(request({ events: [{ ...tune, item: "<script>" }] }), "AU", db, keep, now);

		expect(response.status).toBe(400);
	});

	it("rejects a body that is not JSON", async () => {
		const response = await handleEvents(request("not json"), "AU", db, keep, now);

		expect(response.status).toBe(400);
	});

	it("rejects a body larger than the limit when its declared length says so", async () => {
		const response = await handleEvents(request({ events: [tune] }, { "Content-Length": "20000" }), "AU", db, keep, now);

		expect(response.status).toBe(413);
	});

	it("rejects a body larger than the limit in bytes, counting multi-byte characters", async () => {
		const response = await handleEvents(request({ events: [{ ...tune, item: "–".repeat(6000) }] }), "AU", db, keep, now);

		expect(response.status).toBe(413);
	});

	it("stops reading a body without a declared length once it passes the limit", async () => {
		const chunk = 1024;
		let sent = 0;
		const endless = new ReadableStream<Uint8Array>({
			pull(controller) {
				sent += chunk;
				controller.enqueue(new Uint8Array(chunk).fill(32));
			},
		});
		const streamed = new Request(`${site}/api/events`, {
			method: "POST",
			body: endless,
			duplex: "half",
			headers: { "Origin": site, "User-Agent": browser },
		} as RequestInit);

		const response = await handleEvents(streamed, "AU", db, keep, now);

		expect(response.status).toBe(413);
		expect(sent).toBeLessThanOrEqual(analyticsLimits.maxBodyBytes + 4 * chunk);
	});

	it("rejects a request whose body breaks off before it ends", async () => {
		const broken = new ReadableStream<Uint8Array>({
			pull(controller) {
				controller.error(new TypeError("The connection was closed."));
			},
		});
		const aborted = new Request(`${site}/api/events`, {
			method: "POST",
			body: broken,
			duplex: "half",
			headers: { "Origin": site, "User-Agent": browser },
		} as RequestInit);

		const response = await handleEvents(aborted, "AU", db, keep, now);

		expect(response.status).toBe(400);
		expect((await rows()).results).toEqual([]);
	});

	it("stores a tune under the site's own name for it", async () => {
		await handleEvents(request({ events: [tune] }), "AU", db, keep, now);

		expect((await rows()).results[0]?.["label"]).toBe("Dave Sparks – Night Ride through the Forest");
	});

	it("stores no name for a tune the site never published", async () => {
		await handleEvents(request({ events: [{ ...tune, item: "spotify-unpublished" }] }), "AU", db, keep, now);

		expect((await rows()).results[0]?.["label"]).toBeNull();
	});

	it("drops a request with no user agent without recording it", async () => {
		const response = await handleEvents(request({ events: [tune] }, { "User-Agent": "" }), "AU", db, keep, now);

		expect(response.status).toBe(204);
		expect((await rows()).results).toEqual([]);
	});

	it("still answers success when the database write fails", async () => {
		const failing = { ...db, batch: () => Promise.reject(new Error("D1 unavailable")) };
		const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

		const response = await handleEvents(request({ events: [tune] }), "AU", failing, keep, now);

		expect(response.status).toBe(204);
		expect(logged).toHaveBeenCalledWith("Could not record analytics events.", expect.objectContaining({ message: "D1 unavailable" }));
	});

	it("stores no country when the code is not a two-character code", async () => {
		await handleEvents(request({ events: [tune] }), "unknown", db, keep, now);

		expect((await rows()).results[0]?.["country"]).toBeNull();
	});

	describe("visitor count", () => {
		const visitors = async (): Promise<unknown> =>
			(await db.prepare("SELECT COUNT(*) AS visitors FROM visitors").first<{ visitors: number }>())?.visitors;

		it("counts a visitor once however many batches they send in a day", async () => {
			await handleEvents(request({ events: [tune] }, { "CF-Connecting-IP": "203.0.113.5" }), "AU", db, keep, now);
			await handleEvents(request({ events: [tune] }, { "CF-Connecting-IP": "203.0.113.5" }), "AU", db, keep, now + 60_000);

			expect(await db.prepare("SELECT day, country FROM visitors").all())
				.toEqual({ results: [{ day: "2026-10-07", country: "AU" }] });
		});

		it("counts no visitor when the request carries no address", async () => {
			await handleEvents(request({ events: [tune] }), "AU", db, keep, now);

			expect(await visitors()).toBe(0);
		});

		it("counts no visitor for a crawler", async () => {
			const crawling = request({ events: [tune] }, { "CF-Connecting-IP": "203.0.113.5", "User-Agent": "Googlebot/2.1" });
			await handleEvents(crawling, "US", db, keep, now);

			expect(await visitors()).toBe(0);
		});

		it("counts no visitor for a batch dropped over the daily budget", async () => {
			await reserveStoredRows(db, "2026-10-07", dailyRowBudget);

			await handleEvents(request({ events: [tune] }, { "CF-Connecting-IP": "203.0.113.5" }), "AU", db, keep, now);

			expect(await visitors()).toBe(0);
		});

		it("still stores the events when counting the visitor fails", async () => {
			const failing = {
				...db,
				prepare: (query: string) => (query.includes("visitors") ? db.prepare("SELECT * FROM missing") : db.prepare(query)),
			};
			const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

			const visit = request({ events: [tune] }, { "CF-Connecting-IP": "203.0.113.5" });
			const response = await handleEvents(visit, "AU", failing, keep, now);

			expect(response.status).toBe(204);
			expect((await rows()).results).toHaveLength(1);
			expect(logged).toHaveBeenCalledWith("Could not count the visitor.", expect.anything());
		});
	});

	it("rolls up old events in the background after recording", async () => {
		await handleEvents(request({ events: [tune] }), "AU", db, keep, now);
		await Promise.all(background);

		expect(await db.prepare("SELECT value FROM meta WHERE key = 'rolled-up-on'").first()).toEqual({ value: "2026-10-07" });
	});

	it("counts a visitor once when the roll-up of a request from before midnight finishes after the next day's", async () => {
		const midnight = Date.UTC(2026, 9, 8);
		const visit = (time: number): Promise<Response> =>
			handleEvents(request({ events: [tune] }, { "CF-Connecting-IP": "203.0.113.5" }), "AU", db, keep, time);
		await visit(midnight - 120_000);
		await Promise.all(background);

		await Promise.all([visit(midnight + 1000), visit(midnight - 1000)]);
		await Promise.all(background);
		await visit(midnight - 500);
		await visit(midnight + 86_400_000);
		await Promise.all(background);

		const counted = await db.prepare("SELECT SUM(visitors) AS visitors FROM visitor_totals WHERE day = '2026-10-07'").first();
		expect(counted).toEqual({ visitors: 1 });
	});

	describe("daily row budget", () => {
		const fullBatch = { events: Array.from({ length: analyticsLimits.batchSize }, () => tune) };
		let warned: ReturnType<typeof vi.spyOn>;

		const fillBudget = async (time: number): Promise<void> => {
			for (let stored = 0; stored < dailyRowBudget; stored += analyticsLimits.batchSize)
				await handleEvents(request(fullBatch), "AU", db, keep, time);
		};
		const storedOn = async (day: string): Promise<unknown> =>
			(await db.prepare("SELECT COUNT(*) AS stored FROM events WHERE day = ?").bind(day).first<{ stored: number }>())?.stored;

		beforeEach(() => {
			warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		});

		it("stores every event until the day's stored rows reach the budget", async () => {
			await fillBudget(now);

			expect(await storedOn("2026-10-07")).toBe(dailyRowBudget);
		});

		it("drops a batch once the budget is reached, still answering success", async () => {
			await fillBudget(now);

			const response = await handleEvents(request({ events: [tune] }), "AU", db, keep, now + 60_000);

			expect(response.status).toBe(204);
			expect(await storedOn("2026-10-07")).toBe(dailyRowBudget);
		});

		it("warns once when the budget is reached", async () => {
			await fillBudget(now);
			await handleEvents(request({ events: [tune] }), "AU", db, keep, now + 60_000);

			expect(warned).toHaveBeenCalledTimes(1);
			expect(warned).toHaveBeenCalledWith(expect.stringContaining(`daily budget of ${dailyRowBudget}`));
		});

		it("lets no batch through once a reservation has used the budget, however many arrive together", async () => {
			await reserveStoredRows(db, "2026-10-07", dailyRowBudget - 1);

			await Promise.all(Array.from({ length: 5 }, () => handleEvents(request(fullBatch), "AU", db, keep, now)));

			expect(await storedOn("2026-10-07")).toBe(analyticsLimits.batchSize);
		});

		it("starts a fresh budget at midnight UTC", async () => {
			await fillBudget(now);

			await handleEvents(request({ events: [tune] }), "AU", db, keep, now + 86_400_000);

			expect(await storedOn("2026-10-08")).toBe(1);
		});
	});
});
