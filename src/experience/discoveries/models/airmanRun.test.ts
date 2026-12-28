import { AnimationClip, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { humanBone, runInPlace } from "./airmanRun";

const up = new Vector3(0, 1, 0);

function figure(): Group {
	const root = new Group();
	const hips = new Bone();
	hips.name = humanBone.hips;
	root.add(hips);
	return root;
}

// A clip whose hips run forward along +Z, pitch forward a little, and turn half round about the vertical as they go.
function turningRun(): AnimationClip {
	const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.2);
	const keys = [0, 1, 2].map((key) => new Quaternion().setFromAxisAngle(up, key * Math.PI / 2).multiply(lean));
	return new AnimationClip("run", 2, [
		new VectorKeyframeTrack(`${humanBone.hips}.position`, [0, 1, 2], [0, 1, 0, 0, 1, 1, 0, 1, 2]),
		new QuaternionKeyframeTrack(`${humanBone.hips}.quaternion`, [0, 1, 2], keys.flatMap((key) => key.toArray())),
	]);
}

function key(clip: AnimationClip, name: string, index: number, size: number): number[] {
	const track = clip.tracks.find((candidate) => candidate.name === `${humanBone.hips}.${name}`);
	return Array.from(track?.values.slice(index * size, index * size + size) ?? []);
}

describe("runInPlace", () => {
	it("measures how far a loop carried the figure and keeps the hips over the spot", () => {
		const { clip, loopDistance } = runInPlace(turningRun(), figure());

		expect(loopDistance).toBeCloseTo(2, 1);
		expect(key(clip, "position", 2, 3)).toEqual([0, 1, 0]);
	});

	it("turns the hips back to the heading they start with, keeping their lean", () => {
		const { clip } = runInPlace(turningRun(), figure());
		const last = new Quaternion().fromArray(key(clip, "quaternion", 2, 4));
		const first = new Quaternion().fromArray(key(clip, "quaternion", 0, 4));

		expect(last.angleTo(first)).toBeCloseTo(0);
	});
});
