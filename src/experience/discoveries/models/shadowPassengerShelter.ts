import { Group, Vector3 } from "three/webgpu";
import { PassengerShadow } from "../../materials/passengerShadow";
import { dampAngle } from "../../shared/math";
import type { Vec3 } from "../../shared/vec3";
import { ModelOrientation } from "../../types/Discovery";
import { bearingFromSeat, createPassengerShape, headTarget, posePassenger, type Shuffle, shuffleAt } from "../shadowPassenger";
import { shelterBody } from "../shelterLayout";
import { BusShelter } from "./busShelter";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";

// An empty bus shelter whose bench holds only a passenger's shadow. The passenger looks away down the trail until the
// scene plays, then turns to follow the spark, and later shuffles along the bench away from the visitor to make room.
class ShadowPassengerShelter implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Anchor;
	readonly body = shelterBody;
	private readonly _shape = createPassengerShape();
	private readonly _shadow: PassengerShadow;
	private readonly _shelter: BusShelter;
	private readonly _shuffle: Shuffle = { share: 0, lift: 0 };
	private readonly _local = new Vector3();
	// Which way the passenger looks while waiting, and shuffles: 1 or -1, or 0 until it is chosen on the first frame.
	private _side = 0;
	private _headYaw = 0;
	private _lastMotionTime: number | null = null;

	constructor(context: ModelContext) {
		this._shadow = new PassengerShadow(context.light.field, this._shape);
		this._shelter = new BusShelter(this.group, context.light, this._shadow.light);
	}

	settle(): void {
		this._side = 0;
		this._lastMotionTime = null;
	}

	update(frame: Readonly<VisualFrame>): void {
		const settings = frame.settings.shadow;
		const dt = this._lastMotionTime === null ? 0 : Math.max(0, frame.motionTime - this._lastMotionTime);
		this._lastMotionTime = frame.motionTime;
		if (this._side === 0) {
			this._side = bearingFromSeat(0, this.toLocal(frame.camera)) > 0 ? -1 : 1;
			this._headYaw = headTarget(null, 0, this._side, settings);
		}

		const shuffle = shuffleAt(frame.scene, settings, this._shuffle);
		const seat = shuffle.share * settings.shuffleDistance * this._side;
		const target = headTarget(frame.scene, bearingFromSeat(seat, this.toLocal(frame.spark)), this._side, settings);
		this._headYaw = dampAngle(this._headYaw, target, settings.followRate, dt);
		posePassenger(this._shape, seat, shuffle.lift, this._headYaw);
		this._shadow.update(this._shape, this.group.matrixWorld, settings);
	}

	dispose(): void {
		this._shelter.dispose();
	}

	private toLocal(point: Vec3): Vector3 {
		return this.group.worldToLocal(this._local.set(point.x, point.y, point.z));
	}
}

export function createShadowPassenger(_seed: number, context: ModelContext): DiscoveryVisual {
	return new ShadowPassengerShelter(context);
}
