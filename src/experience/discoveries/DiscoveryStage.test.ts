import type { Group } from "three/webgpu";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../test/configs";
import { flatGround } from "../../test/ground";
import { AssetLibrary } from "../assets/AssetLibrary";
import { SparkField } from "../materials/SparkField";
import { vec3 } from "../shared/vec3";
import { lightShape } from "../simulation/LightShape";
import { type ActiveDiscovery, type BodyShape, DiscoveryOrigin, DiscoveryPhase, DiscoveryType, type Mirroring } from "../types/Discovery";
import { DiscoveryStage, type StageInput } from "./DiscoveryStage";
import { pointBody } from "./reach";

const built = vi.hoisted(() => [] as {
	group: Group;
	eyeshine: number[];
	motionTime: number[];
	animate: boolean[];
	roused: number[];
	settings: unknown[];
	dispose: () => void;
}[]);

// Every model is a one-metre box, with a small part that starts hidden, that records what it is drawn with and its disposal.
// It reports the body of that box. The sugar glider's head is turned towards -Z and the boobook's towards +Z.
vi.mock("./models/registry", async () => {
	const { BoxGeometry, Group, Mesh, MeshBasicMaterial } = await import("three/webgpu");
	const { vi } = await import("vitest");
	const { DiscoveryType, Mirroring, ModelOrientation } = await import("../types/Discovery");
	const mirrorings: Partial<Record<DiscoveryType, Mirroring>> = {
		[DiscoveryType.SugarGlider]: Mirroring.ShowMinusZ,
		[DiscoveryType.Boobook]: Mirroring.ShowPlusZ,
	};
	return {
		discoveryVariantFor: () => 0,
		discoveryVariantCount: (type: DiscoveryType) => (type === DiscoveryType.Possum ? 2 : 1),
		createDiscoveryVisual: (type: DiscoveryType) => {
			const group = new Group();
			const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
			box.position.y = 0.5;
			const hidden = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial());
			hidden.visible = false;
			group.add(box, hidden);
			const record = {
				group,
				eyeshine: [] as number[],
				motionTime: [] as number[],
				animate: [] as boolean[],
				roused: [] as number[],
				settings: [] as unknown[],
				dispose: vi.fn(),
			};
			built.push(record);
			return {
				group,
				orientation: ModelOrientation.Profile,
				mirroring: mirrorings[type],
				body: { bottom: 0, top: 1, side: 0.5 },
				settle: () => undefined,
				update: (frame: { eyeshine: number; motionTime: number; animate: boolean; roused: number; settings: unknown }) => {
					record.eyeshine.push(frame.eyeshine);
					record.motionTime.push(frame.motionTime);
					record.animate.push(frame.animate);
					record.roused.push(frame.roused);
					record.settings.push(frame.settings);
				},
				dispose: record.dispose,
			};
		},
	};
});

const settings = defaultConfig.discoveries;
const light = defaultConfig.light;
const camera = vec3(10, 1.5, 6);

function createStage(onReady: (type: DiscoveryType, body: Readonly<BodyShape>) => void = () => undefined): DiscoveryStage {
	return new DiscoveryStage(new SparkField(), new AssetLibrary(512, () => defaultConfig.downloads), flatGround(), onReady);
}

function discovery(id: number, type: DiscoveryType): ActiveDiscovery {
	return {
		id,
		type,
		x: 10,
		y: 0,
		z: 10,
		facing: 0,
		scale: 1,
		seed: id,
		origin: DiscoveryOrigin.Pause,
		body: pointBody,
		phase: DiscoveryPhase.Unnoticed,
		eyeshineLeft: 1,
	};
}

function input(active: ActiveDiscovery | null, time: number, loading: boolean): StageInput {
	return {
		active,
		view: { position: camera, forward: vec3(0, 0, 1) },
		spark: vec3(10, 0.5, 11.2),
		torch: torchAt(0),
		light,
		settings,
		motion: 1,
		time,
		loading,
	};
}

// A torch 4 m from the discovery, its beam pointed straight at the middle of the body, where it lights it at the given
// brightness.
function torchAt(brightness: number): StageInput["torch"] {
	const shape = lightShape();
	shape.origin.x = 10;
	shape.origin.y = 0.5;
	shape.origin.z = 14;
	shape.direction.z = -1;
	shape.edgeCosine = Math.cos(0.5);
	shape.innerCosine = Math.cos(0.3);
	shape.range = 1000;
	shape.fullDistance = 4;
	shape.glowRadius = 0.01;
	return { shape, glowIntensity: 0, beamIntensity: brightness };
}

describe("DiscoveryStage", () => {
	beforeEach(() => {
		built.length = 0;
	});

	it("keeps the eyeshine of the discovery on show unchanged while another model warms", () => {
		const stage = createStage();
		const narrow = { ...light, beamRange: { ...light.beamRange, moving: 1 } };
		const narrowEyeshine = { ...input(discovery(1, DiscoveryType.Kangaroo), 0, true), light: narrow };
		stage.update(narrowEyeshine);

		stage.prepare(DiscoveryType.Possum, 0);
		stage.update({ ...narrowEyeshine, time: 0.1 });

		expect(built).toHaveLength(2);
		expect(built[0]?.eyeshine).toEqual([0, 0]);
	});

	it("keeps the eyes of a species that needs more light to be found glinting until it has that light", () => {
		const eyeshineBrightness = 2.5;
		const glint = (findBrightness: number): number => {
			built.length = 0;
			const frame = input(discovery(1, DiscoveryType.Kangaroo), 0, false);
			const kangaroo = { ...frame.settings.types[DiscoveryType.Kangaroo], findBrightness };
			createStage().update({
				...frame,
				torch: torchAt(3),
				light: { ...light, eyeshineBrightness },
				settings: { ...frame.settings, types: { ...frame.settings.types, [DiscoveryType.Kangaroo]: kangaroo } },
			});
			return built[0]?.eyeshine.at(-1) ?? Number.NaN;
		};

		expect(glint(1)).toBe(0);
		expect(glint(5)).toBe(1);
	});

	it("puts a discovery's eyes out by light.eyeshineBrightness, fading them from a third of it", () => {
		const glint = (eyeshineBrightness: number): number => {
			built.length = 0;
			createStage().update({
				...input(discovery(1, DiscoveryType.Kangaroo), 0, false),
				torch: torchAt(3),
				light: { ...light, eyeshineBrightness },
			});
			return built[0]?.eyeshine.at(-1) ?? Number.NaN;
		};

		const putOut = glint(2.5);
		const fading = glint(5);
		const untouched = glint(12);

		expect(putOut).toBe(0);
		expect(fading).toBeGreaterThan(0);
		expect(fading).toBeLessThan(1);
		expect(untouched).toBe(1);
	});

	it("dims a discovery's eyeshine by the share of it left as it fades out", () => {
		const glint = (eyeshineLeft: number): number => {
			built.length = 0;
			createStage().update({ ...input({ ...discovery(1, DiscoveryType.Kangaroo), eyeshineLeft }, 0, false), torch: torchAt(0) });
			return built[0]?.eyeshine.at(-1) ?? Number.NaN;
		};

		const full = glint(1);
		const half = glint(0.5);

		expect(full).toBeGreaterThan(0);
		expect(half).toBeCloseTo(full / 2);
	});

	it("keeps an unattended discovery still while the torch leaves it dark", () => {
		const stage = createStage();

		stage.update({ ...input(discovery(1, DiscoveryType.Kangaroo), 0, false), torch: torchAt(0) });

		expect(built[0]?.animate.at(-1)).toBe(false);
	});

	it("starts a discovery's idle motion once the torch begins to fade its eyes", () => {
		const stage = createStage();

		stage.update({ ...input(discovery(1, DiscoveryType.Kangaroo), 0, false), torch: torchAt(light.eyeshineBrightness / 2) });

		expect(built[0]?.eyeshine.at(-1)).toBeGreaterThan(0);
		expect(built[0]?.eyeshine.at(-1)).toBeLessThan(1);
		expect(built[0]?.animate.at(-1)).toBe(true);
	});

	it("rouses the snake as the spark comes close, however brightly the torch lights it", () => {
		const stage = createStage();
		const active = discovery(1, DiscoveryType.RedBellyBlackSnake);
		const sparkAt = (distance: number) => vec3(10, 0.5, 10 + distance);
		const roused = (distance: number, time: number): number => {
			stage.update({ ...input(active, time, false), spark: sparkAt(distance), torch: torchAt(20) });
			return built[0]?.roused.at(-1) ?? Number.NaN;
		};

		const far = roused(12, 0);
		const nearing = roused(8, 0.1);
		const close = roused(5, 0.2);

		expect(far).toBe(0);
		expect(nearing).toBeGreaterThan(0);
		expect(nearing).toBeLessThan(1);
		expect(close).toBe(1);
	});

	it("advances motion time by each frame's step scaled by the motion at that frame", () => {
		const stage = createStage();
		const active = discovery(1, DiscoveryType.Kangaroo);

		stage.update(input(active, 1, false));
		stage.update(input(active, 2, false));
		stage.update({ ...input(active, 3, false), motion: 0.25 });

		expect(built[0]?.motionTime).toEqual([0, 1, 1.25]);
	});

	it("culls a warmed model as usual once warming is over", () => {
		const stage = createStage();
		stage.prepare(DiscoveryType.Possum, 0);
		stage.update(input(null, 0, true));
		const box = built[0]?.group.children[0];
		const culledWhileWarming = box?.frustumCulled;

		stage.update(input(null, 0.1, true));

		expect(culledWhileWarming).toBe(false);
		expect(box?.frustumCulled).toBe(true);
	});

	it("shows a part that starts hidden while warming, so it compiles too, and hides it again afterwards", () => {
		const stage = createStage();
		stage.prepare(DiscoveryType.Possum, 0);
		stage.update(input(null, 0, true));
		const part = built[0]?.group.children[1];
		const shownWhileWarming = part?.visible;

		stage.update(input(null, 0.1, true));

		expect(shownWhileWarming).toBe(true);
		expect(part?.visible).toBe(false);
	});

	it("builds each species' model once and reuses it for every later appearance", () => {
		const stage = createStage();
		stage.update(input(discovery(1, DiscoveryType.Kangaroo), 0, false));
		stage.update(input(null, 0.1, false));

		stage.update(input(discovery(2, DiscoveryType.Kangaroo), 0.2, false));

		expect(built).toHaveLength(1);
		expect(built[0]?.group.visible).toBe(true);
	});

	// An even seed shows the camera a profile's +Z side and an odd one its -Z side.
	it.each([
		[DiscoveryType.SugarGlider, 2, -1],
		[DiscoveryType.SugarGlider, 1, 1],
		[DiscoveryType.Boobook, 2, 1],
		[DiscoveryType.Boobook, 1, -1],
		[DiscoveryType.Kangaroo, 2, 1],
	])("mirrors a model only when its head would turn away from the camera (%s, seed %i)", (type, seed, across) => {
		const stage = createStage();

		stage.update(input(discovery(seed, type), 0, false));

		expect(built[0]?.group.scale.z).toBe(across);
	});

	it("draws one prepared model per frame out of sight behind the camera while loading, then hides it", () => {
		const stage = createStage();
		stage.prepare(DiscoveryType.Possum, 0);
		stage.prepare(DiscoveryType.Koala, 0);

		stage.update(input(null, 0, true));
		const first = built[0]?.group;
		const drawnBehindCamera = first?.visible === true && first.position.z < camera.z;
		const pendingAfterOne = stage.warmPending;
		stage.update(input(null, 0.016, true));

		expect(drawnBehindCamera).toBe(true);
		expect(pendingAfterOne).toBe(1);
		expect(built).toHaveLength(2);
		expect(first?.visible).toBe(false);
		expect(stage.warmPending).toBe(0);
	});

	it("waits for the forest to settle before warming once loading has finished", () => {
		const stage = createStage();
		stage.prepare(DiscoveryType.Possum, 0);
		stage.update(input(null, 0, false));
		stage.update(input(null, 1, false));
		const builtWhileSettling = built.length;

		stage.update(input(null, 3, false));

		expect(builtWhileSettling).toBe(0);
		expect(built).toHaveLength(1);
	});

	it("reports a species' body, taken from its model, when the species is ready", () => {
		const ready = vi.fn<(type: DiscoveryType, body: Readonly<BodyShape>) => void>();
		const stage = createStage(ready);
		stage.prepare(DiscoveryType.Koala, 0);

		stage.update(input(null, 0, true));
		stage.update(input(null, 0.1, true));

		expect(ready.mock.calls).toEqual([[DiscoveryType.Koala, { bottom: 0, top: 1, side: 0.5 }]]);
	});

	it("reports a species ready only once every variant has been drawn", () => {
		const ready = vi.fn<(type: DiscoveryType, body: Readonly<BodyShape>) => void>();
		const stage = createStage(ready);
		stage.prepare(DiscoveryType.Possum, 0);
		stage.prepare(DiscoveryType.Possum, 1);
		stage.update(input(null, 0, true));
		stage.update(input(null, 0.016, true));
		const readyAfterOne = ready.mock.calls.length;

		stage.update(input(null, 0.032, true));

		expect(readyAfterOne).toBe(0);
		expect(ready.mock.calls.map(([type]) => type)).toEqual([DiscoveryType.Possum]);
	});

	it("reports a species ready the frame after its model is drawn, not while it is drawn", () => {
		const ready = vi.fn();
		const stage = createStage(ready);
		stage.prepare(DiscoveryType.Koala, 0);

		stage.update(input(null, 0, true));
		const readyWhileDrawn = ready.mock.calls.length;
		stage.update(input(null, 0.016, true));

		expect(readyWhileDrawn).toBe(0);
		expect(ready).toHaveBeenCalledWith(DiscoveryType.Koala, expect.anything());
	});

	it("draws each model with the discovery settings of the frame it is drawn in", () => {
		const stage = createStage();
		const tuned = { ...settings, eyeshineFadeStart: 0.5 };
		stage.update(input(discovery(1, DiscoveryType.Kangaroo), 0, true));

		stage.update({ ...input(discovery(1, DiscoveryType.Kangaroo), 0.1, true), settings: tuned });

		expect(built[0]?.settings).toEqual([settings, tuned]);
	});

	it("disposes every pooled model once when disposed", () => {
		const stage = createStage();
		stage.prepare(DiscoveryType.Possum, 0);
		stage.prepare(DiscoveryType.Possum, 1);
		for (let time = 0; time < 1; time += 0.1)
			stage.update(input(discovery(1, DiscoveryType.Kangaroo), time, true));

		stage.dispose();

		expect(built).toHaveLength(3);
		for (const { dispose } of built)
			expect(dispose).toHaveBeenCalledOnce();
	});

	it("forgets the models still waiting to warm when disposed", () => {
		const stage = createStage();
		stage.prepare(DiscoveryType.Possum, 0);
		stage.prepare(DiscoveryType.Koala, 0);
		stage.update(input(null, 0, true));

		stage.dispose();

		expect(stage.warmPending).toBe(0);
	});

	it("draws the active discovery again when it is reused after being disposed", () => {
		const stage = createStage();
		stage.update(input(discovery(1, DiscoveryType.Kangaroo), 0, true));

		stage.dispose();
		stage.update(input(discovery(1, DiscoveryType.Kangaroo), 0.1, true));

		expect(stage.group.children.some((child) => child.visible)).toBe(true);
	});
});
