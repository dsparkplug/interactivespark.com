import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { emptyChunk } from "../../test/forestChunks";
import { frame, runFrames } from "../../test/frames";
import { mothClock, mothLeavingTime, mothStirTime } from "../discoveries/bogongMoths";
import { shelterBody } from "../discoveries/shelterLayout";
import { vec3 } from "../shared/vec3";
import { type ActiveDiscovery, DiscoveryOrigin, DiscoveryPhase, DiscoveryType } from "../types/Discovery";
import { MovementState } from "../types/MovementState";
import { SceneStep } from "../types/ShelterScene";
import { type SceneInput, ShelterSceneRunner } from "./ShelterSceneRunner";
import { waitingScene } from "./shelterScenes";

const { airman, moths, yowie } = defaultConfig.discoveries;
const stirDistance = 3;

// A shelter at the origin whose opening faces along +x, where the spark and the visitor are, on level ground with
// nothing else on it.
class SceneWorld {
	readonly runner = new ShelterSceneRunner();
	readonly active: ActiveDiscovery;
	readonly input: SceneInput;
	private readonly _movement = { isMoving: false, state: MovementState.LongPause };

	constructor(type: DiscoveryType, scale = 1) {
		this.active = {
			id: 1,
			type,
			x: 0,
			y: 0,
			z: 0,
			facing: 0,
			scale,
			seed: 1,
			origin: DiscoveryOrigin.Pause,
			body: shelterBody,
			phase: DiscoveryPhase.Hidden,
			eyeshineLeft: 1,
			scene: waitingScene(),
		};
		const chunk = emptyChunk(0, { start: -1000, end: 1000 });
		this.input = {
			time: 0,
			movement: this._movement,
			forest: { slotCount: 1, chunkAt: () => chunk },
			spark: vec3(stirDistance, 1, 0),
			restingView: vec3(stirDistance + 1, 1, 0),
			eyesAhead: () => [],
		};
	}

	get step(): SceneStep | undefined {
		return this.active.scene?.step;
	}

	get holdsSlot(): boolean {
		return this.runner.holdsSlot(this.active, defaultConfig);
	}

	get drawsTorch(): boolean {
		return this.runner.drawsTorch(this.active, this.input, defaultConfig);
	}

	stir(): boolean {
		return this.runner.stir(this.active, this.input, defaultConfig);
	}

	moveSpark(distance: number): void {
		this.input.spark.x = distance;
	}

	travel(): void {
		this._movement.isMoving = true;
	}

	stop(): void {
		this._movement.isMoving = false;
	}

	// Returns how many of the frames a scene started to play on.
	run(seconds: number): number {
		let played = 0;
		runFrames(seconds, () => {
			this.runner.updateSmother(this.input, frame, defaultConfig);
			if (this.runner.update(this.active, this.input, frame, defaultConfig))
				played++;
		});
		return played;
	}
}

function lungedYowie(): SceneWorld {
	const world = new SceneWorld(DiscoveryType.Yowie);
	world.stir();
	world.run(yowie.waitTime + yowie.lungeTime + frame * 3);
	return world;
}

function swarmingMoths(scale = 1): SceneWorld {
	const world = new SceneWorld(DiscoveryType.BogongMoths, scale);
	world.stir();
	world.run(mothStirTime(moths) + 1);
	return world;
}

describe("ShelterSceneRunner", () => {
	it("leaves a scene waiting, holding neither the slot nor travel, until it is stirred", () => {
		const world = new SceneWorld(DiscoveryType.BogongMoths);

		const played = world.run(10);

		expect(played).toBe(0);
		expect(world.step).toBe(SceneStep.Waiting);
		expect(world.holdsSlot).toBe(false);
		expect(world.runner.holdsTravel(world.active)).toBe(false);
	});

	it("reports a stirred scene as playing on one frame alone, once it has stirred for its stir time", () => {
		const world = new SceneWorld(DiscoveryType.BogongMoths);
		world.stir();

		const early = world.run(mothStirTime(moths) - frame * 2);
		const later = world.run(2);

		expect([early, later]).toEqual([0, 1]);
	});

	it("leaves a scene with a runner waiting while no route can be planned", () => {
		const world = new SceneWorld(DiscoveryType.BurningAirman);

		const stirred = world.stir();

		expect(stirred).toBe(false);
		expect(world.step).toBe(SceneStep.Waiting);
	});

	it("could start a scene only with the spark in front of its opening", () => {
		const { runner, active, input } = new SceneWorld(DiscoveryType.ShadowPassenger);

		expect(runner.couldStart(active, vec3(stirDistance, 1, 0), input, defaultConfig)).toBe(true);
		expect(runner.couldStart(active, vec3(-stirDistance, 1, 0), input, defaultConfig)).toBe(false);
	});

	it("puts the light out only once the Yowie has lunged for the lunge time, then holds travel", () => {
		const world = new SceneWorld(DiscoveryType.Yowie);
		world.stir();
		world.run(yowie.waitTime + yowie.lungeTime - frame * 3);
		const before = world.runner.blackout;

		world.run(frame * 6);

		expect(before).toBe(false);
		expect(world.runner.blackout).toBe(true);
		expect(world.runner.holdsTravel(null)).toBe(true);
	});

	it("brings the light back by itself once the discovery that put it out has gone", () => {
		const { runner, input } = lungedYowie();
		const seconds = yowie.smotherTime + yowie.darkTime + yowie.wakeTime + frame * 4;

		runFrames(seconds, () => runner.updateSmother(input, frame, defaultConfig));

		expect(runner.blackout).toBe(false);
		expect(runner.smother).toBe(0);
	});

	it("settles the Yowie back to wait when the visitor moves on while it stirs", () => {
		const world = new SceneWorld(DiscoveryType.Yowie);
		world.stir();

		world.travel();
		world.run(yowie.waitTime * 2);

		expect(world.step).toBe(SceneStep.Waiting);
		expect(world.runner.blackout).toBe(false);
	});

	it("holds the slot while the moths follow the spark, and then until they have had time to leave", () => {
		const world = swarmingMoths();
		const following = world.holdsSlot;

		world.moveSpark(moths.followReach + 0.5);
		world.run(mothLeavingTime(moths) - frame * 3);
		const leaving = world.holdsSlot;
		world.run(frame * 6);

		expect(following).toBe(true);
		expect(leaving).toBe(true);
		expect(world.holdsSlot).toBe(false);
	});

	it("holds the slot while the airman runs, until the last of his embers have died", () => {
		const world = new SceneWorld(DiscoveryType.BurningAirman);
		world.active.scene = { step: SceneStep.Stirring, time: 0, route: [{ x: 0, z: 0 }, { x: airman.runSpeed * 2, z: 0 }] };
		const stirring = world.holdsSlot;

		world.run(airman.flickerTime + 2 + airman.emberLife - 0.2);
		const dying = world.holdsSlot;
		world.run(0.4);

		expect(stirring).toBe(true);
		expect(dying).toBe(true);
		expect(world.holdsSlot).toBe(false);
	});

	it("leaves the torch to a visitor who stopped at a shelter placed ahead and found it, even as they set off again", () => {
		const world = new SceneWorld(DiscoveryType.ShadowPassenger);
		world.active.origin = DiscoveryOrigin.Travel;
		world.travel();
		const ahead = world.drawsTorch;
		world.active.phase = DiscoveryPhase.Revealed;
		const foundMoving = world.drawsTorch;

		world.stop();
		const stopped = world.drawsTorch;
		world.travel();

		expect(ahead).toBe(true);
		expect(foundMoving).toBe(true);
		expect(stopped).toBe(false);
		expect(world.drawsTorch).toBe(false);
	});

	it.each([0.5, 1, 2])("has the moths leave once the spark is beyond their reach in metres, at a shelter scale of %s", (scale) => {
		const world = swarmingMoths(scale);
		world.moveSpark(moths.followReach - 0.1);
		world.run(1);
		const within = world.active.scene?.leftAt;
		const clock = mothClock(world.active.scene ?? null, moths);

		world.moveSpark(moths.followReach + 0.1);
		world.run(1);

		expect(within).toBeUndefined();
		expect(world.active.scene?.leftAt).toBeCloseTo(clock + frame, 6);
	});

	it("lets moths that stirred from beyond their reach follow the spark a margin further", () => {
		const world = new SceneWorld(DiscoveryType.BogongMoths);
		world.moveSpark(moths.followReach + 1);
		world.stir();
		world.run(1);

		world.moveSpark(moths.followReach + 1 + moths.reachMargin - 0.1);
		world.run(1);
		const within = world.active.scene?.leftAt;
		world.moveSpark(moths.followReach + 1 + moths.reachMargin + 0.1);
		world.run(1);

		expect(within).toBeUndefined();
		expect(world.active.scene?.leftAt).toBeDefined();
	});
});
