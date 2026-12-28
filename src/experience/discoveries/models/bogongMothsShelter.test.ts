import { beforeEach, describe, expect, it, vi } from "vitest";
import { modelContext } from "../../../test/discoveryLight";
import { flatGround } from "../../../test/ground";
import { visualFrame } from "../../../test/visualFrame";
import { vec3 } from "../../shared/vec3";
import { DiscoveryType } from "../../types/Discovery";
import { SceneStep, type ShelterScene } from "../../types/ShelterScene";
import { mothClock, neverLeaves } from "../bogongMoths";
import { createBogongMoths } from "./bogongMothsShelter";
import type { DiscoveryVisual } from "./DiscoveryVisual";
import type { MothSwarm } from "./mothSwarm";

const swarms = vi.hoisted(() => [] as MothSwarm[]);

vi.mock("./mothSwarm", async (importOriginal) => {
	const original = await importOriginal<{ MothSwarm: typeof MothSwarm }>();
	return {
		MothSwarm: class extends original.MothSwarm {
			constructor(...args: ConstructorParameters<typeof MothSwarm>) {
				super(...args);
				swarms.push(this);
			}
		},
	};
});

function shelterAt(scale: number): { shelter: DiscoveryVisual; swarm: MothSwarm } {
	const shelter = createBogongMoths(1, modelContext(DiscoveryType.BogongMoths));
	shelter.group.scale.setScalar(scale);
	shelter.group.updateWorldMatrix(true, true);
	shelter.settle(flatGround());
	const [swarm] = swarms;
	if (!swarm)
		throw new Error("Expected the shelter to make a swarm.");
	return { shelter, swarm };
}

describe("Bogong moths", () => {
	const settings = visualFrame().settings.moths;
	const near = vec3(2, 1, 0);

	beforeEach(() => {
		swarms.length = 0;
	});

	it.each([0.5, 1, 2])("leave when the scene says the spark went out of reach, at a shelter scale of %s", (scale) => {
		const { shelter, swarm } = shelterAt(scale);
		const scene: ShelterScene = { step: SceneStep.Playing, time: 1 };
		shelter.update(visualFrame({ spark: near, scene }));
		const far = vec3(settings.followReach * 1.5, 1, 0);
		shelter.update(visualFrame({ spark: far, scene }));
		const following = swarm.leaveAt.value;

		scene.leftAt = mothClock(scene, settings);
		shelter.update(visualFrame({ spark: far, scene }));

		expect(following).toBe(neverLeaves);
		expect(swarm.leaveAt.value).toBe(scene.leftAt);
	});

	it("leave from where they last circled the spark", () => {
		const { shelter, swarm } = shelterAt(1);
		const scene: ShelterScene = { step: SceneStep.Playing, time: 1 };
		shelter.update(visualFrame({ spark: near, scene }));

		scene.leftAt = mothClock(scene, settings);
		shelter.update(visualFrame({ spark: vec3(20, 1, 0), scene }));

		expect(swarm.leaveFrom.value.x).toBeCloseTo(near.x);
	});
});
