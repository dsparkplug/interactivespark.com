import { type BufferGeometry, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { fungusGillsFrom } from "../materials/FungusMaterial";
import {
	branchPoint,
	branchRadius,
	canopyHang,
	drawnTrunkRadius,
	treeForms,
	trunkFlatSides,
	trunkPoint,
	trunkRings,
	trunkSides,
} from "../procedural/treeForms";
import { vec3 } from "../shared/vec3";
import { CardAnchor } from "../types/CardAnchor";
import {
	barkAttribute,
	branchVertexCount,
	createCrossedCardsGeometry,
	createFungusGeometry,
	createFungusPoolGeometry,
	createRootGeometry,
	createStubGeometry,
	createStumpGeometry,
	createStumpTopGeometry,
	createTrunkGeometry,
	stubForms,
	trunkVertexCount,
} from "./geometry";

describe("createStubGeometry", () => {
	it("closes to a point at its tip and is marked as unswaying branch bark", () => {
		const geometry = createStubGeometry([]);
		const position = geometry.getAttribute("position");
		const uv = geometry.getAttribute("uv");
		const bark = geometry.getAttribute(barkAttribute);
		const tips = Array.from({ length: position.count }, (_, i) => i).filter((i) => position.getX(i) > 0.4999);
		const first = tips[0] ?? 0;
		const spread = (i: number) => Math.hypot(position.getY(i) - position.getY(first), position.getZ(i) - position.getZ(first));
		const tipSpread = Math.max(...tips.map(spread));

		expect(tips.length).toBeGreaterThan(0);
		expect(tipSpread).toBeLessThan(1e-6);
		expect(Array.from({ length: uv.count }, (_, i) => uv.getY(i)).every((v) => v === 0)).toBe(true);
		expect(Array.from({ length: bark.count }, (_, i) => bark.getX(i)).every((mark) => mark === 1)).toBe(true);
	});

	it("adds a tube for each twig, marked as unswaying branch bark", () => {
		const bare = createStubGeometry([]).getAttribute("position").count;
		const twigs = stubForms.at(-1) ?? [];
		const geometry = createStubGeometry(twigs);
		const uv = geometry.getAttribute("uv");
		const bark = geometry.getAttribute(barkAttribute);

		expect(twigs.length).toBeGreaterThan(0);
		expect(geometry.getAttribute("position").count).toBeGreaterThan(bare);
		expect(Array.from({ length: uv.count }, (_, i) => uv.getY(i)).every((v) => v === 0)).toBe(true);
		expect(Array.from({ length: bark.count }, (_, i) => bark.getX(i)).every((mark) => mark === 1)).toBe(true);
	});
});

const forms = treeForms.map((form, index) => [index, form] as const);

describe("createTrunkGeometry", () => {
	it.each(forms)("gives form %i normals that point out of the trunk", (_, form) => {
		const geometry = createTrunkGeometry(form);
		const position = geometry.getAttribute("position");
		const normal = geometry.getAttribute("normal");
		const centre = vec3();
		let outward = 0;
		for (let i = 0; i < trunkVertexCount; i++) {
			trunkPoint(form, position.getY(i), centre);
			const dx = position.getX(i) - centre.x;
			const dz = position.getZ(i) - centre.z;
			if (dx * normal.getX(i) + dz * normal.getZ(i) > 0)
				outward++;
		}

		expect(outward / trunkVertexCount).toBeGreaterThan(0.95);
	});

	it.each(forms)("marks only form %i's branch vertices as branch bark", (_, form) => {
		const bark = createTrunkGeometry(form).getAttribute(barkAttribute);
		const marks = Array.from({ length: bark.count }, (_, i) => bark.getX(i));

		expect(marks.slice(0, trunkVertexCount).every((mark) => mark === 0)).toBe(true);
		expect(marks.slice(trunkVertexCount).every((mark) => mark === 1)).toBe(true);
	});

	it.each(forms)("gives form %i's whole trunk one bark circumference, its girth about a tenth of the way up", (_, form) => {
		const geometry = createTrunkGeometry(form);
		const bark = geometry.getAttribute(barkAttribute);
		const position = geometry.getAttribute("position");
		const ring = 2 * (trunkSides + 1);
		let perimeter = 0;
		for (let side = ring; side < ring + trunkSides; side++) {
			const next = side + 1;
			perimeter += Math.hypot(
				position.getX(next) - position.getX(side),
				position.getY(next) - position.getY(side),
				position.getZ(next) - position.getZ(side),
			);
		}
		const circumferences = new Set(Array.from({ length: trunkVertexCount }, (_, i) => bark.getY(i)));

		expect(circumferences.size).toBe(1);
		expect(bark.getY(0) / perimeter).toBeCloseTo(1, 1);
	});

	it.each(forms)("runs form %i's branch bark along each branch by its length in circumferences", (_, form) => {
		const bark = createTrunkGeometry(form).getAttribute(barkAttribute);
		const base = vec3();
		const tip = vec3();

		form.branches.forEach((branch, index) => {
			const first = trunkVertexCount + index * branchVertexCount;
			const last = first + branchVertexCount - 1;
			branchPoint(form, branch, 0, base);
			branchPoint(form, branch, 1, tip);
			const straightLength = Math.hypot(tip.x - base.x, tip.y - base.y, tip.z - base.z);
			const circumference = 2 * Math.PI * branchRadius(form, branch);

			const span = bark.getY(last) - bark.getY(first);

			expect(span).toBeGreaterThanOrEqual(straightLength / circumference);
			expect(span).toBeLessThan(1.25 * straightLength / circumference);
		});
	});
});

// The largest difference between the normals of two vertices that share a position, among vertices in [from, to).
// A tube's broken end closes to a point, where a whole ring shares one position, so only pairs count.
function largestSeamGap(geometry: BufferGeometry, from: number, to: number): { pairs: number; gap: number } {
	const position = geometry.getAttribute("position");
	const normal = geometry.getAttribute("normal");
	const groups = new Map<string, number[]>();
	for (let i = from; i < Math.min(to, position.count); i++) {
		const key = [position.getX(i), position.getY(i), position.getZ(i)].map((value) => value.toFixed(5)).join();
		groups.set(key, [...groups.get(key) ?? [], i]);
	}
	const pairs = [...groups.values()].filter((group) => group.length === 2);
	const gaps = pairs.map(([a = 0, b = 0]) =>
		Math.hypot(normal.getX(a) - normal.getX(b), normal.getY(a) - normal.getY(b), normal.getZ(a) - normal.getZ(b)));
	return { pairs: pairs.length, gap: Math.max(0, ...gaps) };
}

describe("The distance around a drawn trunk, which sizes the scribbles on it", () => {
	const around = (form: (typeof treeForms)[number], t: number): number => 2 * Math.PI * drawnTrunkRadius(form, t) * trunkFlatSides;

	it("is the distance along its flat sides at every ring and between them", () => {
		for (const form of treeForms) {
			const position = createTrunkGeometry(form).getAttribute("position");
			const corner = (ring: number, side: number): Vector3 =>
				new Vector3().fromBufferAttribute(position, ring * (trunkSides + 1) + side);
			for (const height of [0, 0.3, 1, 1.5, 4.25, 9, 14.5]) {
				const ring = Math.floor(height);
				const at = (side: number): Vector3 => corner(ring, side).lerp(corner(ring + 1, side), height - ring);
				let drawn = 0;
				for (let side = 0; side < trunkSides; side++)
					drawn += at(side).distanceTo(at(side + 1));

				expect(drawn / around(form, height / trunkRings)).toBeCloseTo(1, 2);
			}
		}
	});

	it("gets shorter all the way up, so scribbles that fit at the top of a row fit all the way down it", () => {
		for (const form of treeForms) {
			for (let t = 0; t < 1; t += 0.01)
				expect(around(form, t + 0.01)).toBeLessThan(around(form, t));
		}
	});
});

describe("tube seams", () => {
	const [form] = treeForms;
	if (!form)
		throw new Error("Expected at least one tree form.");

	const trunk = createTrunkGeometry(form);
	const cases = [
		["trunk", trunk, 0, trunkVertexCount],
		["branch", trunk, trunkVertexCount, Infinity],
		["root", createRootGeometry(), 0, Infinity],
		["stub", createStubGeometry(stubForms.at(-1) ?? []), 0, Infinity],
	] as const;

	it.each(cases)("gives the two vertices on each seam of a %s one normal", (_, geometry, from, to) => {
		const { pairs, gap } = largestSeamGap(geometry, from, to);

		expect(pairs).toBeGreaterThan(0);
		expect(gap).toBeLessThan(1e-6);
	});
});

describe("createCrossedCardsGeometry", () => {
	it("hangs a canopy card from its anchor near the top edge", () => {
		const geometry = createCrossedCardsGeometry(CardAnchor.Top);

		geometry.computeBoundingBox();

		expect(geometry.boundingBox?.max.y).toBeCloseTo(canopyHang);
		expect(geometry.boundingBox?.min.y).toBeCloseTo(canopyHang - 1);
	});
});

describe("createFungusGeometry", () => {
	it("roots the stem inside the wood and holds the cap out from it", () => {
		const geometry = createFungusGeometry();
		const position = geometry.getAttribute("position");
		const uv = geometry.getAttribute("uv");
		const stem: number[] = [];
		const cap: number[] = [];

		for (let i = 0; i < position.count; i++)
			(uv.getY(i) < fungusGillsFrom ? stem : cap).push(position.getX(i));
		const capMiddle = cap.reduce((sum, x) => sum + x, 0) / cap.length;

		expect(Math.min(...stem)).toBeLessThan(0);
		expect(capMiddle).toBeGreaterThan(0.5);
	});
});

describe("createFungusPoolGeometry", () => {
	it("lays one disc on the ground and stands one against the bark", () => {
		const geometry = createFungusPoolGeometry();
		const position = geometry.getAttribute("position");
		let onGround = 0;
		let onBark = 0;

		for (let i = 0; i < position.count; i++) {
			if (Math.abs(position.getY(i)) < 1e-6)
				onGround++;
			else if (Math.abs(position.getX(i)) < 1e-6)
				onBark++;
		}

		expect(onGround).toBeGreaterThan(0);
		expect(onBark).toBeGreaterThan(0);
		expect(onGround + onBark).toBe(position.count);
	});
});

describe("createStumpGeometry", () => {
	it("closes its bark with a sawn top that meets it all round", () => {
		const bark = createStumpGeometry().getAttribute("position");
		const top = createStumpTopGeometry().getAttribute("position");
		const key = (x: number, y: number, z: number) => [x, y, z].map((value) => value.toFixed(5)).join(",");
		const barkPoints = new Set(Array.from({ length: bark.count }, (_, i) => key(bark.getX(i), bark.getY(i), bark.getZ(i))));
		const rim = Array.from({ length: top.count }, (_, i) => i).filter((i) => Math.hypot(top.getX(i), top.getZ(i)) > 0.8);

		expect(rim.length).toBeGreaterThan(0);
		for (const i of rim)
			expect(barkPoints.has(key(top.getX(i), top.getY(i), top.getZ(i)))).toBe(true);
	});

	it("reaches below the ground, so a stump on a slope shows no gap", () => {
		const geometry = createStumpGeometry();

		geometry.computeBoundingBox();

		expect(geometry.boundingBox?.min.y).toBeLessThan(0);
	});
});
