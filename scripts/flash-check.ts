// Checks the forest's effects against WCAG 2.3.1's flash thresholds. Each scene is stepped one frame at a time on a
// virtual clock at 60 frames a second, however slowly the machine renders, and every frame is measured. Run
// `bun run flashes`; the accessibility plan records the results. It exits with 1 if any scene fails, or if a scene's
// effect never happened, since a dark, still forest would otherwise pass without measuring anything.
import type { Browser, CDPSession, Page } from "@playwright/test";
import sharp from "sharp";
import { analyseFlashes, flashAreas, type FlashResult, type FrameReading, readFrame } from "../build/flashAnalysis.ts";
import type { DiscoveryType } from "../src/experience/types/Discovery.ts";
import { withForestBrowser, withForestServer } from "./forestBrowser.ts";

const framesPerSecond = 60;
const viewport = { width: 1024, height: 768 };
// Frames are measured at a quarter of their size, which is ample for areas a third of the screen wide.
const sampleScale = 0.25;
// WCAG's area is a quarter of a 10 degree field of view, which it puts at 341 by 256 pixels of a 1024 by 768 screen.
const areas = flashAreas(viewport.width * sampleScale, viewport.height * sampleScale, 85, 64, 16);
const onTrack = { x: viewport.width / 2, y: viewport.height * 0.56 };
const awayFromTrack = { x: viewport.width * 0.94, y: viewport.height * 0.55 };
const shelterSeconds = 24;
const sceneSeconds = 16;

type Snapshot = NonNullable<Window["__sparkTest"]>["simulation"];
// Node cannot run an enum, so a discovery is named by its value.
type DiscoveryName = `${DiscoveryType}`;
type FlashStep = (count: number) => void;

interface Session {
	page: Page;
	cdp: CDPSession;
	readings: FrameReading[];
}

// act may end the recording early by returning true before a frame, and watch by returning true after one.
interface Hooks {
	act?: (frame: number) => Promise<boolean>;
	watch?: (state: Snapshot | null) => boolean;
}

interface Outcome {
	note: string;
	measured: boolean;
}

interface Scene {
	name: string;
	place?: DiscoveryName;
	query?: Record<string, string>;
	reducedMotion?: boolean;
	run: (session: Session) => Promise<Outcome>;
}

interface SceneResult extends FlashResult, Outcome {
	scene: string;
	frames: number;
}

// The functions passed to the page run in the browser.
function installVirtualClock(frameLength: number): void {
	const callbacks = new Map<number, FrameRequestCallback>();
	let nextId = 1;
	let now = 0;
	window.requestAnimationFrame = (callback) => {
		callbacks.set(nextId, callback);
		return nextId++;
	};
	window.cancelAnimationFrame = (id) => {
		callbacks.delete(id);
	};
	performance.now = () => now;
	Reflect.set(window, "__flashStep", (count: number) => {
		for (let frame = 0; frame < count; frame++) {
			now += frameLength;
			const due = [...callbacks.values()];
			callbacks.clear();
			for (const callback of due)
				callback(now);
		}
	});
}

const frameTimeout = 30_000;

// Playwright never times out an evaluation or a CDP call, so a frame that hangs would stall the whole run.
async function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
	let timer: NodeJS.Timeout | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error(`${what} took more than ${frameTimeout / 1000} seconds.`)), frameTimeout);
	});
	try {
		return await Promise.race([promise, timeout]);
	} finally {
		clearTimeout(timer);
	}
}

function step(page: Page, count = 1): Promise<void> {
	return withTimeout(page.evaluate((frames) => (Reflect.get(window, "__flashStep") as FlashStep)(frames), count), "A frame");
}

function snapshot(page: Page): Promise<Snapshot | null> {
	return page.evaluate(() => window.__sparkTest?.simulation ?? null);
}

// Runs frames until the forest has drawn a few dozen and, for a placed scene, has its models ready to place.
async function warmUp(page: Page, place: Scene["place"]): Promise<void> {
	for (let attempt = 0; attempt < 600; attempt++) {
		await step(page, 10);
		const ready = await page.evaluate((type) => {
			const hook = window.__sparkTest;
			return (hook?.frameCount ?? 0) > 60 && (type === undefined || hook?.discoveryLoaded(type as DiscoveryType) === true);
		}, place);
		if (ready)
			return;
	}
	throw new Error(`The forest did not finish loading${place ? ` ${place}` : ""}.`);
}

async function captureFrame(cdp: CDPSession): Promise<FrameReading> {
	const clip = { x: 0, y: 0, ...viewport, scale: sampleScale };
	const { data } = await withTimeout(cdp.send("Page.captureScreenshot", { format: "png", clip }), "A screenshot");
	const image = sharp(Buffer.from(data, "base64")).removeAlpha().raw();
	const { data: pixels, info } = await image.toBuffer({ resolveWithObject: true });
	return readFrame(pixels, info.width, info.height, info.channels, areas);
}

// Records frames for the given seconds, calling act before each frame with its number, and watch after it every half
// second with the simulation's snapshot. Either may end the recording early by returning true.
async function record(session: Session, seconds: number, hooks: Hooks = {}): Promise<void> {
	const { act, watch } = hooks;
	const { page, cdp, readings } = session;
	for (let frame = 0; frame < seconds * framesPerSecond; frame++) {
		if (act && await act(frame))
			return;

		await step(page);
		readings.push(await captureFrame(cdp));
		if (readings.length % (framesPerSecond * 5) === 0)
			console.log(`  ${readings.length} frames`);
		if (watch && frame % (framesPerSecond / 2) === 0 && watch(await snapshot(page)))
			return;
	}
}

async function openScene(browser: Browser, baseUrl: string, { query, place, reducedMotion }: Scene): Promise<Session> {
	const page = await browser.newPage({ viewport, reducedMotion: reducedMotion ? "reduce" : "no-preference" });
	await page.addInitScript(installVirtualClock, 1000 / framesPerSecond);
	const params = new URLSearchParams({ seed: "1", test: "", quality: "high", renderer: "webgl", ...query });
	if (place)
		params.set("place", place);
	await page.goto(`${baseUrl}?${params}`);
	await warmUp(page, place);
	const cdp = await page.context().newCDPSession(page);
	return { page, cdp, readings: [] };
}

// Each scene returns a note for the results and whether its effect happened, so it measured what it names.
async function travelAndStop(session: Session): Promise<Outcome> {
	await session.page.mouse.move(onTrack.x, onTrack.y);
	await record(session, 5);
	const travelled = (await snapshot(session.page))?.travelDistance ?? 0;
	await session.page.mouse.move(awayFromTrack.x, awayFromTrack.y);
	await record(session, 7);
	return { note: `travelled ${travelled.toFixed(1)} m and stopped`, measured: travelled > 1 };
}

async function onePulse(session: Session): Promise<Outcome> {
	await session.page.focus("[role=application]");
	await record(session, 1);
	await session.page.keyboard.press("Enter");
	await record(session, 3);
	const pulses = (await snapshot(session.page))?.pulseCount ?? 0;
	return { note: pulses === 1 ? "one pulse" : `${pulses} pulses`, measured: pulses === 1 };
}

// A visitor tapping Enter five times a second, faster than the pulse's cooldown lets it repeat.
async function rapidPulses(session: Session): Promise<Outcome> {
	await session.page.focus("[role=application]");
	let pulses = 0;
	await record(session, 4, {
		act: async (frame) => {
			if (frame % (framesPerSecond / 5) === 0)
				await session.page.keyboard.press("Enter");
			return false;
		},
		watch: (state) => {
			pulses = state?.pulseCount ?? pulses;
			return false;
		},
	});
	return { note: `${pulses} pulses`, measured: pulses > 1 };
}

function isRevealed(state: Snapshot | null, type: DiscoveryName): boolean {
	const shown: string | undefined = state?.discovery?.type;
	return shown === type && state?.discovery?.revealed === true;
}

function watchFor(type: DiscoveryName): Scene["run"] {
	return async (session) => {
		let revealed = false;
		await record(session, sceneSeconds, {
			watch: (state) => {
				revealed ||= isRevealed(state, type);
				return false;
			},
		});
		return { note: revealed ? `${type} revealed` : `${type} never revealed`, measured: revealed };
	};
}

// A bus shelter's scene runs once the torch has lit inside it, and the Yowie's ends when the light comes back.
function watchShelter(type: DiscoveryName): Scene["run"] {
	return async (session) => {
		let revealed = false;
		let darkest = 0;
		await record(session, shelterSeconds, {
			watch: (state) => {
				revealed ||= isRevealed(state, type);
				darkest = Math.max(darkest, state?.smother ?? 0);
				return type === "yowie" && darkest === 1 && state?.smother === 0;
			},
		});
		if (type === "yowie") {
			const note = darkest === 1 ? "the light went out and came back" : `the light went only ${Math.round(darkest * 100)}% out`;
			return { note, measured: darkest === 1 };
		}
		return { note: revealed ? `${type} revealed` : `${type} never revealed`, measured: revealed };
	};
}

const scenes: readonly Scene[] = [
	{ name: "Travelling, then stopping", run: travelAndStop },
	{ name: "One pulse of light", run: onePulse },
	{ name: "Pulses as fast as Enter is tapped", run: rapidPulses },
	{ name: "Campfire and tent", place: "tent", run: watchFor("tent") },
	{ name: "Hiker's head torch", place: "hiker", run: watchFor("hiker") },
	// On seed 1 the biker finds no tree near its spot, so it never appears.
	{ name: "Biker's helmet light", place: "biker", query: { seed: "2" }, run: watchFor("biker") },
	{ name: "Shadow passenger", place: "shadowPassenger", run: watchShelter("shadowPassenger") },
	{ name: "Bogong moths", place: "bogongMoths", run: watchShelter("bogongMoths") },
	{ name: "Burning airman", place: "burningAirman", run: watchShelter("burningAirman") },
	{ name: "Yowie", place: "yowie", run: watchShelter("yowie") },
	{ name: "Yowie, reduced motion", place: "yowie", reducedMotion: true, run: watchShelter("yowie") },
];

async function runScene(browser: Browser, baseUrl: string, scene: Scene): Promise<SceneResult> {
	const opened = await openScene(browser, baseUrl, scene);
	const { note, measured } = await scene.run(opened);
	const analysis = analyseFlashes(opened.readings, framesPerSecond);
	return { scene: scene.name, note, frames: opened.readings.length, ...analysis, measured, passes: measured && analysis.passes };
}

function printResult(result: SceneResult): void {
	const checked = result.passes ? "pass" : "FAIL";
	const verdict = result.measured ? checked : "NOT MEASURED";
	const flashes = `${result.generalTransitions / 2} flashes/s, ${result.redTransitions / 2} red`;
	const margin = `largest change ${result.largestLuminanceChange.toFixed(3)} of 0.1, red ${result.largestRedChange.toFixed(1)} of 20`;
	console.log(`${verdict}  ${result.scene} (${result.frames} frames, ${result.note}): ${flashes}; ${margin}`);
}

const only = process.argv[2];
const chosen = scenes.filter((scene) => !only || scene.name.toLowerCase().includes(only.toLowerCase()));
const failed = await withForestServer(async (baseUrl) => {
	let anyFailed = false;
	for (const scene of chosen) {
		console.log(`${scene.name}…`);
		// Each scene has a browser of its own, because a long run in one browser was seen to stall.
		const result = await withForestBrowser((browser) => runScene(browser, baseUrl, scene));
		printResult(result);
		anyFailed ||= !result.passes;
	}
	return anyFailed;
});
process.exitCode = failed ? 1 : 0;
