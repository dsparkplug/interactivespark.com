import { Group, Vector3 } from "three/webgpu";
import type { Vec3 } from "../../shared/vec3";
import { ModelOrientation } from "../../types/Discovery";
import { leaveDirection, mothClock, neverLeaves } from "../bogongMoths";
import { shelterBody } from "../shelterLayout";
import { BusShelter } from "./busShelter";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { MothSwarm } from "./mothSwarm";

// A bus shelter whose upper back wall is packed with resting Bogong moths. Once the torch settles on them they stir and
// pour out to circle the spark, following it until it is out of reach of the shelter, and then stream away towards the
// ranges.
class BogongMothsShelter implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Anchor;
	readonly body = shelterBody;
	private readonly _shelter: BusShelter;
	private readonly _swarm: MothSwarm;
	private readonly _local = new Vector3();
	private readonly _direction = new Vector3();

	constructor(seed: number, context: ModelContext) {
		this._shelter = new BusShelter(this.group, context.light);
		this._swarm = new MothSwarm(context.light, seed);
		this.group.add(this._swarm.mesh);
	}

	settle(): void {}

	update(frame: Readonly<VisualFrame>): void {
		const settings = frame.settings.moths;
		const swarm = this._swarm;
		const clock = mothClock(frame.scene, settings);
		const leaveAt = frame.scene?.leftAt ?? neverLeaves;
		swarm.spark.value.copy(this.toLocal(frame.spark));
		swarm.sync(settings);
		swarm.clock.value = clock;
		swarm.leaveAt.value = leaveAt;
		swarm.camera.value.copy(this.toLocal(frame.camera));
		if (clock < leaveAt)
			swarm.leaveFrom.value.copy(swarm.spark.value);

		leaveDirection(settings.leaveBearing, this._direction);
		const origin = this._local.setFromMatrixPosition(this.group.matrixWorld);
		swarm.leaveDirection.value.copy(this.group.worldToLocal(origin.add(this._direction)));
	}

	dispose(): void {
		this._shelter.dispose();
		this._swarm.dispose();
	}

	private toLocal(point: Vec3): Vector3 {
		return this.group.worldToLocal(this._local.set(point.x, point.y, point.z));
	}
}

export function createBogongMoths(seed: number, context: ModelContext): DiscoveryVisual {
	return new BogongMothsShelter(seed, context);
}
