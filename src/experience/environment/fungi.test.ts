import { type BufferGeometry, Color, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { fungusStemLift, fungusStemRoot } from "../procedural/fungusForm";
import type { GroundSurface } from "../procedural/GroundSurface";
import { treeForms } from "../procedural/treeForms";
import type { FungusInstance, StumpInstance, TreeInstance } from "../types/ForestChunk";
import { createStumpGeometry, createTrunkGeometry } from "./geometry";
import { writeFungus, writeStump, writeTree } from "./instanceWriters";

const material = new MeshBasicMaterial({ side: DoubleSide });
const trunks = treeForms.map((form) => createTrunkGeometry(form));
const stumpGeometry = createStumpGeometry();
const location = { along: 0, lateral: 0 };
// How far outside the wood a ray starts, and how far off the drawn bark a cap or stem may be.
const probe = 0.5;
const tolerance = 0.01;

interface Hosted {
	fungus: FungusInstance;
	mesh: Mesh;
	host: TreeInstance | StumpInstance;
}

function meshOf(geometry: BufferGeometry, write: (matrix: Matrix4) => void): Mesh {
	const mesh = new Mesh(geometry, material);
	mesh.matrixAutoUpdate = false;
	write(mesh.matrix);
	mesh.updateMatrixWorld(true);
	return mesh;
}

function hostedFungi(config: typeof defaultConfig, ground: GroundSurface): Hosted[] {
	const colour = new Color();
	const chunks = Array.from({ length: 20 }, (_, index) => generateBareChunk(index, 9, ground, config));
	return chunks.flatMap((chunk) => {
		const trees = chunk.trees.map((tree) => {
			const trunk = trunks[tree.form];
			if (!trunk)
				throw new Error("A tree has no trunk geometry.");

			return { host: tree, mesh: meshOf(trunk, (matrix) => writeTree(tree, matrix, colour)) };
		});
		const stumps = chunk.stumps.map((stump) => ({
			host: stump,
			mesh: meshOf(stumpGeometry, (matrix) => writeStump(stump, matrix, colour)),
		}));
		const hosts = [...trees, ...stumps];
		return chunk.fungi.map((fungus) => {
			const apart = (host: TreeInstance | StumpInstance) => Math.hypot(fungus.x - host.x, fungus.z - host.z);
			const nearest = hosts.reduce((best, candidate) => (apart(candidate.host) < apart(best.host) ? candidate : best));
			return { fungus, ...nearest };
		});
	});
}

// How far a point stands out from the drawn wood, measured along a level ray from outside straight towards the host's
// centre. It is negative inside the wood, and infinite where the ray misses, as it does above a stump's cut.
function standOff(mesh: Mesh, host: TreeInstance | StumpInstance, point: Vector3): number {
	const outward = new Vector3(point.x - host.x, 0, point.z - host.z).normalize();
	const start = point.clone().addScaledVector(outward, probe);
	const hit = new Raycaster(start, outward.negate(), 0, probe * 2).intersectObject(mesh)[0];
	return hit ? hit.distance - probe : Infinity;
}

// How far each cap's stem root stands out from the drawn wood, or 0 where it is in the ground.
function rootStandOffs(fungi: readonly Hosted[], ground: GroundSurface): number[] {
	const matrix = new Matrix4();
	return fungi.map(({ fungus, mesh, host }) => {
		writeFungus(fungus, matrix, new Color());
		const root = new Vector3(fungusStemRoot, fungusStemLift, 0).applyMatrix4(matrix);
		const floor = ground.groundHeightAt(root.x, root.z, host.along - 3, host.along + 3, location);
		return root.y < floor ? 0 : standOff(mesh, host, root);
	});
}

describe("ghost fungi", () => {
	const ground = testGround(3);
	const fungi = hostedFungi(defaultConfig, ground);

	it("grow on both trees and stumps", () => {
		expect(fungi.filter(({ host }) => "form" in host).length).toBeGreaterThan(100);
		expect(fungi.filter(({ host }) => !("form" in host)).length).toBeGreaterThan(50);
	});

	it("stand their caps against the drawn bark rather than inside it", () => {
		const sunk = fungi
			.map(({ fungus, mesh, host }) => standOff(mesh, host, new Vector3(fungus.x, fungus.y, fungus.z)))
			.filter((offset) => offset < -tolerance);

		expect(sunk).toEqual([]);
	});

	it("root each stem in the drawn wood or the ground", () => {
		const floating = rootStandOffs(fungi, ground).filter((offset) => offset > tolerance);

		expect(floating).toEqual([]);
	});

	// On level ground, because a stump this short is buried too little to meet a slope all round.
	it("keep below the cut of a stump shorter than a cluster", () => {
		const short = withConfig({ terrain: { amplitude: 0 }, stumps: { heightMin: 0.1, heightMax: 0.2, fungusShare: 1 } });
		const level = testGround(3, short);
		const onStumps = hostedFungi(short, level).filter(({ host }) => !("form" in host));

		expect(onStumps.length).toBeGreaterThan(50);
		expect(rootStandOffs(onStumps, level).filter((offset) => offset > tolerance)).toEqual([]);
	});
});
