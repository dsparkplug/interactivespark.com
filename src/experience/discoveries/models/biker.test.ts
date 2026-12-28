import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { AnimationClip, Bone, Vector3 } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { modelContext } from "../../../test/discoveryLight";
import { boxModel } from "../../../test/gltf";
import { DiscoveryType } from "../../types/Discovery";
import { createBiker } from "./biker";
import { GltfDiscoveryModel } from "./GltfDiscoveryModel";
import { headTorch } from "./headTorch";

// A rider with the head bone that the head torch hangs from, and the clip it plays.
function riderModel(): GLTF {
	const model = boxModel();
	const head = new Bone();
	head.name = headTorch.bone;
	model.scene.add(head);
	return { ...model, animations: [new AnimationClip("idle", 1, [])] };
}

describe("Biker", () => {
	it("stands the rider on the slope beneath their feet rather than at the height of the spot", () => {
		const biker = createBiker(boxModel(), riderModel(), 1, modelContext(DiscoveryType.Biker));
		const slope = { heightAt: (x: number, z: number) => 2 + 0.3 * x - 0.2 * z };
		biker.group.position.set(0, 2, 0);
		biker.group.rotation.y = 1;
		biker.group.scale.setScalar(1.05);
		biker.group.updateWorldMatrix(true, true);

		biker.settle?.(slope);

		const rider = biker.group.children[1];
		const feet = rider?.getWorldPosition(new Vector3()) ?? new Vector3();
		expect(feet.y).toBeCloseTo(slope.heightAt(feet.x, feet.z));
		expect(feet.y).not.toBeCloseTo(2);
	});

	it("starts both the bike and the rider again from rest each time the pair is placed", () => {
		const biker = createBiker(boxModel(), riderModel(), 1, modelContext(DiscoveryType.Biker));
		const settle = vi.spyOn(GltfDiscoveryModel.prototype, "settle");

		biker.settle?.({ heightAt: () => 0 });

		expect(settle).toHaveBeenCalledTimes(2);
	});
});
