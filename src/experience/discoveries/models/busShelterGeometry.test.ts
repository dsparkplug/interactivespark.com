import type { BufferGeometry } from "three/webgpu";
import { Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { openingHalfAngle, openingHeight, shelterHeight, shelterRadius } from "../shelterLayout";
import { createBench, createShellInside, createShellOutside } from "./busShelterGeometry";

const built = { outside: createShellOutside(), inside: createShellInside(), bench: createBench() };

function vertices(geometry: BufferGeometry): Vector3[] {
	const position = geometry.getAttribute("position");
	return Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
}

describe("the bus shelter's geometry", () => {
	it("keeps within the shelter's drawn size", () => {
		for (const geometry of Object.values(built)) {
			for (const point of vertices(geometry)) {
				expect(Math.hypot(point.x, point.z)).toBeLessThanOrEqual(shelterRadius + 1e-6);
				expect(point.y).toBeLessThanOrEqual(shelterHeight + 1e-6);
			}
		}
	});

	it("leaves the front third of the wall open below the band", () => {
		const inOpening = vertices(built.outside).filter((point) =>
			Math.abs(Math.atan2(point.z, point.x)) < openingHalfAngle - 0.01 && point.y < openingHeight - 0.01);

		expect(inOpening).toEqual([]);
	});

	it("winds every triangle to face the way its normals point, so none is culled from the side it shows", () => {
		const [a, b, c, edge, other, normal] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
		for (const geometry of Object.values(built)) {
			const position = geometry.getAttribute("position");
			const normals = geometry.getAttribute("normal");
			const index = geometry.getIndex()?.array ?? [];
			for (let i = 0; i < index.length; i += 3) {
				const [ia, ib, ic] = [index[i] ?? 0, index[i + 1] ?? 0, index[i + 2] ?? 0];
				a.fromBufferAttribute(position, ia);
				b.fromBufferAttribute(position, ib);
				c.fromBufferAttribute(position, ic);
				const face = edge.subVectors(b, a).cross(other.subVectors(c, a));
				if (face.length() < 1e-9)
					continue;

				normal.fromBufferAttribute(normals, ia);
				expect(face.dot(normal)).toBeGreaterThan(0);
			}
		}
	});
});
