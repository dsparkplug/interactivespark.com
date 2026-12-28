import { type BufferGeometry, Color, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import { spinWeb } from "../procedural/orbWeb";
import { rootNominalRadius, stubCentre, stubRadius, twigReach, twigsFrom } from "../procedural/stubShape";
import { treeFormOf, treeForms, treeLocalToWorld, trunkPoint } from "../procedural/treeForms";
import { vec3 } from "../shared/vec3";
import type { RootInstance, TreeInstance } from "../types/ForestChunk";
import type { WebSite } from "../types/WebSite";
import { createStubGeometry, createTrunkGeometry, stubForms } from "./geometry";
import { stubFormOf, writeRoot, writeTree } from "./instanceWriters";

const chunks = [2, 3, 4].map((index) => generateBareChunk(index, 11, testGround(23), defaultConfig));
const webs = chunks.flatMap((chunk) => chunk.anchors.flatMap(({ web }) => (web ? [web] : [])));
const stubs = stubForms.map((twigs) => createStubGeometry(twigs));
const trunks = treeForms.map((form) => createTrunkGeometry(form));
const material = new MeshBasicMaterial({ side: DoubleSide });
const stubEnds = 3;
const outside = 0.15;
// An end is never short of the drawn wood, which hides the last of its thread. The bark it lies behind is flat-sided,
// and flared on a trunk.
const short = 0.001;
const stubDepth = 0.01;
const trunkDepth = 0.05;

function meshOf(geometry: BufferGeometry | undefined, matrix: Matrix4): Mesh {
	if (!geometry)
		throw new Error("The wood has no such form.");

	const mesh = new Mesh(geometry, material);
	mesh.matrixAutoUpdate = false;
	mesh.matrix.copy(matrix);
	mesh.updateMatrixWorld(true);
	return mesh;
}

function drawnStub(perch: RootInstance): Mesh {
	const matrix = new Matrix4();
	writeRoot(perch, matrix, new Color());
	return meshOf(stubs[stubFormOf(perch, stubForms.length)], matrix);
}

function drawnTrunk(tree: TreeInstance): Mesh {
	const matrix = new Matrix4();
	writeTree(tree, matrix, new Color());
	return meshOf(trunks[tree.form], matrix);
}

// How far inside the drawn wood a point lies, measured back along a direction out of the wood, or infinity if the wood
// is not there.
function depthIn(wood: Mesh, point: Vector3, out: Vector3): number {
	const ray = new Raycaster(point.clone().addScaledVector(out, outside), out.clone().negate(), 0, outside * 2);
	const hit = ray.intersectObject(wood)[0];
	return hit ? outside - hit.distance : Infinity;
}

// The nearest point on a stub's drawn centreline, found by sampling it.
function nearestOnStub(perch: RootInstance, point: Vector3): Vector3 {
	const matrix = new Matrix4();
	writeRoot(perch, matrix, new Color());
	const centres = Array.from({ length: 2001 }, (_, step) => {
		const { x, y, z } = stubCentre(step / 2000, vec3());
		return new Vector3(x, y, z).applyMatrix4(matrix);
	});
	return centres.reduce((nearest, centre) => (centre.distanceTo(point) < nearest.distanceTo(point) ? centre : nearest));
}

function trunkCentreAt(tree: TreeInstance, share: number): Vector3 {
	const { x, y, z } = treeLocalToWorld(tree, trunkPoint(treeFormOf(tree), share, vec3()), vec3());
	return new Vector3(x, y, z);
}

// A web's threads in the world, as the ends of each.
function threadsInWorld(web: WebSite): [Vector3, Vector3][] {
	const matrix = new Matrix4().makeRotationY(web.facing).setPosition(web.hub.x, web.hub.y, web.hub.z);
	return spinWeb(web, [], defaultConfig.discoveries.web).map(({ start, end }) => [
		new Vector3(start.x, start.y, start.z).applyMatrix4(matrix),
		new Vector3(end.x, end.y, end.z).applyMatrix4(matrix),
	]);
}

describe("the threads that hold a web up", () => {
	it("end on the drawn stub", () => {
		expect(webs.length).toBeGreaterThan(30);
		for (const { perch, ends } of webs) {
			const stub = drawnStub(perch);
			for (const end of ends.slice(0, stubEnds)) {
				const point = new Vector3(end.x, end.y, end.z);
				const depth = depthIn(stub, point, point.clone().sub(nearestOnStub(perch, point)).normalize());

				expect(depth).toBeGreaterThan(-short);
				expect(depth).toBeLessThan(stubDepth);
				expect(end.sway).toBe(0);
			}
		}
	}, slowTestTimeout);

	it("end on the drawn trunk", () => {
		for (const { tree, ends } of webs) {
			const trunk = drawnTrunk(tree);
			for (const end of ends.slice(stubEnds)) {
				const point = new Vector3(end.x, end.y, end.z);
				const out = point.clone().sub(trunkCentreAt(tree, end.sway)).setY(0).normalize();
				const depth = depthIn(trunk, point, out);

				expect(depth).toBeGreaterThan(-short);
				expect(depth).toBeLessThan(trunkDepth);
			}
		}
	}, slowTestTimeout);
});

describe("a web", () => {
	// A thread that slants down the trunk enters the bark this far before its end.
	const slant = 0.12;
	// Casting a ray along every thread is slow, so only some of the webs are checked.
	const sampled = webs.filter((_, index) => index % 20 === 0);

	it("meets its own trunk, stub and twigs only where each thread that holds it up is tied", () => {
		expect(sampled.length).toBeGreaterThan(3);
		for (const web of sampled) {
			const wood = [drawnStub(web.perch), drawnTrunk(web.tree)];
			const ends = web.ends.map(({ x, y, z }) => new Vector3(x, y, z));
			for (const [start, end] of threadsInWorld(web)) {
				const direction = end.clone().sub(start);
				const length = direction.length();
				if (length === 0)
					continue;

				const reach = ends.some((tied) => tied.distanceTo(start) < 1e-6) ? slant : 0;
				const ray = new Raycaster(start, direction.normalize(), reach, length);
				expect(ray.intersectObjects(wood)).toEqual([]);
			}
		}
	}, slowTestTimeout);
});

describe("stub twigs", () => {
	it("stay within the reach that webs keep clear of", () => {
		const bare = stubs[0]?.getAttribute("position").count ?? 0;
		for (const geometry of stubs) {
			const position = geometry.getAttribute("position");
			for (let vertex = bare; vertex < position.count; vertex++) {
				const t = position.getX(vertex) + 0.5;
				const fromAxis = Math.hypot(position.getY(vertex), position.getZ(vertex));

				expect(t).toBeGreaterThan(twigsFrom);
				expect(fromAxis).toBeLessThan(rootNominalRadius * twigReach);
			}
		}
		expect(stubRadius(0)).toBeLessThanOrEqual(rootNominalRadius);
	});
});
