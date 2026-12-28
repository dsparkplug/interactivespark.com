import { beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { DiscoveryType } from "../types/Discovery";
import { QualityLevel } from "../types/QualityLevel";
import { RendererPreference } from "../types/RendererBackend";
import { parseExperienceParams } from "./urlParams";

describe("parseExperienceParams", () => {
	let warn: MockInstance<typeof console.warn>;

	beforeEach(() => {
		warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
	});

	it("returns defaults for an empty query string", () => {
		const params = parseExperienceParams("");

		expect(params).toEqual({
			seed: null,
			quality: null,
			renderer: RendererPreference.Auto,
			debug: false,
			test: false,
			config: undefined,
			preview: null,
			previewScales: [1],
			previewEyeshine: true,
			previewThreat: false,
			place: null,
		});
		expect(warn).not.toHaveBeenCalled();
	});

	it("reads every supported parameter", () => {
		const query = "?seed=42&quality=LOW&renderer=webgl&debug&test&preview=koala&scale=1.3&eyeshine=off&threat&place=wombat&at=5,-2";
		const params = parseExperienceParams(query);

		expect(params).toEqual({
			seed: 42,
			quality: QualityLevel.Low,
			renderer: RendererPreference.WebGl,
			debug: true,
			test: true,
			config: undefined,
			preview: { all: false, type: DiscoveryType.Koala },
			previewScales: [1.3],
			previewEyeshine: false,
			previewThreat: true,
			place: { type: DiscoveryType.Wombat, ahead: 5, side: -2 },
		});
		expect(warn).not.toHaveBeenCalled();
	});

	it("parses a JSON configuration override and ignores invalid JSON with a warning", () => {
		const valid = parseExperienceParams(`?config=${encodeURIComponent(JSON.stringify({ spark: { distance: 5 } }))}`);
		const invalid = parseExperienceParams("?config={oops");

		expect(valid.config).toEqual({ spark: { distance: 5 } });
		expect(invalid.config).toBeUndefined();
		expect(warn).toHaveBeenCalledOnce();
	});

	it("reads a preview of every type, or of one type whatever its case", () => {
		expect(parseExperienceParams("?preview=all").preview).toEqual({ all: true });
		expect(parseExperienceParams("?preview=SugarGlider").preview).toEqual({ all: false, type: DiscoveryType.SugarGlider });
	});

	it("reports a preview that names no discovery type and shows the forest instead", () => {
		const params = parseExperienceParams("?preview=koalla");

		expect(params.preview).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("koalla"));
	});

	it("places a discovery of any case at the default spot when no spot is given", () => {
		const params = parseExperienceParams("?place=WOMBAT");

		expect(params.place).toEqual({ type: DiscoveryType.Wombat, ahead: 6, side: 3 });
		expect(warn).not.toHaveBeenCalled();
	});

	it("places a bus shelter further ahead and nearer the middle of the view, so the torch can light all of it", () => {
		const params = parseExperienceParams("?place=bogongMoths");

		expect(params.place).toEqual({ type: DiscoveryType.BogongMoths, ahead: 8, side: 2.5 });
	});

	it("falls back to a bus shelter's own spot when the spot given is unusable", () => {
		const params = parseExperienceParams("?place=shadowPassenger&at=0,1");

		expect(params.place).toEqual({ type: DiscoveryType.ShadowPassenger, ahead: 8, side: 2.5 });
	});

	it("reports a place that names no discovery type and places nothing", () => {
		const params = parseExperienceParams("?place=wombatt&at=5,1");

		expect(params.place).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?place=wombatt"));
	});

	it.each(["5", "5,1,2", "0,1", "-3,1", "41,0", "5,-41", "5,abc", ",1", ""])("reports the unusable spot %j and uses the default", (at) => {
		const params = parseExperienceParams(`?place=wombat&at=${at}`);

		expect(params.place).toEqual({ type: DiscoveryType.Wombat, ahead: 6, side: 3 });
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?at="));
	});

	it("reports a spot given without a discovery to place there", () => {
		const params = parseExperienceParams("?at=5,1");

		expect(params.place).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?at=5,1"));
	});

	it("reads a list of preview scales and reports and drops any that are not sensible", () => {
		const params = parseExperienceParams("?preview=sugarGlider&scale=1, 1.3,abc,,0,1.5,99");

		expect(params.previewScales).toEqual([1, 1.3, 1.5]);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?scale="));
	});

	it("falls back to scale 1 when no preview scale is usable", () => {
		expect(parseExperienceParams("?scale=abc").previewScales).toEqual([1]);
	});

	it.each(["0", "off", "false", "no", " OFF "])("turns preview eyeshine off with %j", (value) => {
		expect(parseExperienceParams(`?eyeshine=${value}`).previewEyeshine).toBe(false);
	});

	it.each(["0", "off", "false", "no"])("leaves the preview threat display off with %j", (value) => {
		expect(parseExperienceParams(`?threat=${value}`).previewThreat).toBe(false);
	});

	it.each(["debug", "test"] as const)("turns %s off with a switch value that means off", (name) => {
		const params = parseExperienceParams(`?${name}=0`);

		expect(params[name]).toBe(false);
		expect(warn).not.toHaveBeenCalled();
	});

	it.each(["", "1", "on", "true", "yes"])("turns debug and test on with %j", (value) => {
		const params = parseExperienceParams(`?debug=${value}&test=${value}`);

		expect(params.debug).toBe(true);
		expect(params.test).toBe(true);
	});

	it.each([
		["debug", false],
		["test", false],
		["eyeshine", true],
		["threat", false],
	] as const)("reports an unrecognised value for the %s switch and leaves it as if absent", (name, absent) => {
		const params = parseExperienceParams(`?${name}=maybe`);
		const values = { debug: params.debug, test: params.test, eyeshine: params.previewEyeshine, threat: params.previewThreat };

		expect(values[name]).toBe(absent);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining(`?${name}=maybe`));
	});

	it.each(["-1", "1.5", "abc", "4294967296", ""])("reports and ignores the invalid seed %j", (seed) => {
		expect(parseExperienceParams(`?seed=${seed}`).seed).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?seed="));
	});

	it("reports and ignores an unknown quality or renderer", () => {
		const params = parseExperienceParams("?quality=hgh&renderer=WEBGPU");

		expect(params.quality).toBeNull();
		expect(params.renderer).toBe(RendererPreference.Auto);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?quality=hgh"));
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?renderer=WEBGPU"));
	});

	it.each(["quality", "renderer", "config", "preview", "scale", "place"])("reports an empty ?%s", (name) => {
		parseExperienceParams(`?${name}=`);

		expect(warn).toHaveBeenCalledWith(expect.stringContaining(`?${name}=`));
	});
});
