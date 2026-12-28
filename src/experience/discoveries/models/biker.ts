import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Group } from "three/webgpu";
import type { HeightField } from "../../procedural/HeightField";
import { ModelDimension } from "../../types/Assets";
import { type BodyShape, ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";
import { restOnGround } from "./groundRest";
import { headTorch } from "./headTorch";
import { mountainBikeOptions } from "./mountainBike";

const riderOptions: GltfModelOptions = {
	size: 1.8,
	dimension: ModelDimension.Height,
	orientation: ModelOrientation.Front,
	animation: "idle",
	glow: { ...headTorch, offset: [0, 0.2, 0.23] },
};

// The rider stands by the handlebars on the trail side of the bike, clear of them and turned partly towards it.
const riderPosition = [0.85, 0, 0.6] as const;
const riderTurn = -0.5;

// A rider resting beside their bike, which leans on the tree behind. The pair turns towards the visitor only as far
// as keeps the tree behind it, so the bike leans into the trunk and the rider stands clear of it.
class Biker implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.AgainstTree;
	readonly body: BodyShape;
	private readonly _parts: readonly GltfDiscoveryModel[];
	private readonly _rider: Group;

	constructor(bike: GLTF, rider: GLTF, seed: number, light: DiscoveryLight) {
		const bikeModel = new GltfDiscoveryModel(bike, mountainBikeOptions, seed, light);
		const riderModel = new GltfDiscoveryModel(rider, riderOptions, seed, light);
		riderModel.group.position.set(...riderPosition);
		riderModel.group.rotation.y = riderTurn;
		this.group.add(bikeModel.group, riderModel.group);
		this._parts = [bikeModel, riderModel];
		this._rider = riderModel.group;
		const { body: onBike } = bikeModel;
		const { body: standing } = riderModel;
		this.body = {
			bottom: Math.min(onBike.bottom, standing.bottom + riderPosition[1]),
			top: Math.max(onBike.top, standing.top + riderPosition[1]),
			side: Math.min(onBike.side, standing.side),
		};
	}

	// The rider stands a metre from the spot the pair is placed on, so on a slope the ground under their feet is
	// higher or lower than the spot.
	settle(ground: HeightField): void {
		for (const part of this._parts)
			part.settle(ground);
		restOnGround(this._rider, ground);
	}

	update(frame: Readonly<VisualFrame>): void {
		for (const part of this._parts)
			part.update(frame);
	}

	dispose(): void {
		for (const part of this._parts)
			part.dispose();
	}
}

export function createBiker(bike: GLTF, rider: GLTF, seed: number, context: ModelContext): DiscoveryVisual {
	return new Biker(bike, rider, seed, context.light);
}
