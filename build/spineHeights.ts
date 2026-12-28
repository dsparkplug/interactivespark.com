// Taubin's pair of steps: each shrinking step is followed by a slightly larger inflating one, so the broad body keeps
// its size while thin spikes, which shrink far faster, are smoothed away.
const shrink = 0.5;
const inflate = -0.53;

// How far each vertex stands out of a smoothed copy of the surface, from 0 on the body to 1 at the tallest points, so
// a shader can tell a spine's tip from its shaft and from the fur between spines. Smoothing pulls a thin spike back into
// the body far faster than it moves the broad body itself. Vertices that share a position, as they do along a texture
// seam, are joined first so the seam does not cut the surface apart.
export function spineHeights(
	positions: ArrayLike<number>,
	normals: ArrayLike<number>,
	index: ArrayLike<number> | null,
	iterations: number,
	tallest: number,
): Float32Array {
	const vertexCount = positions.length / 3;
	const welded = new Int32Array(vertexCount);
	const firstOf: number[] = [];
	const byPosition = new Map<string, number>();
	for (let v = 0; v < vertexCount; v++) {
		const key = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`;
		let id = byPosition.get(key);
		if (id === undefined) {
			id = firstOf.length;
			byPosition.set(key, id);
			firstOf.push(v);
		}
		welded[v] = id;
	}

	const neighbours = firstOf.map(() => new Set<number>());
	const triangleCount = index ? index.length / 3 : vertexCount / 3;
	const corner = (i: number): number => welded[index ? Number(index[i]) : i] ?? 0;
	for (let t = 0; t < triangleCount; t++) {
		const a = corner(t * 3);
		const b = corner(t * 3 + 1);
		const c = corner(t * 3 + 2);
		neighbours[a]?.add(b).add(c);
		neighbours[b]?.add(a).add(c);
		neighbours[c]?.add(a).add(b);
	}
	const rings = neighbours.map((ring) => [...ring]);

	const count = firstOf.length;
	let smooth = new Float64Array(count * 3);
	let next = new Float64Array(count * 3);
	firstOf.forEach((v, id) => {
		smooth[id * 3] = Number(positions[v * 3]);
		smooth[id * 3 + 1] = Number(positions[v * 3 + 1]);
		smooth[id * 3 + 2] = Number(positions[v * 3 + 2]);
	});
	for (let pass = 0; pass < iterations; pass++) {
		rings.forEach((ring, id) => {
			if (ring.length === 0) {
				next.set(smooth.subarray(id * 3, id * 3 + 3), id * 3);
				return;
			}
			const step = pass % 2 === 0 ? shrink : inflate;
			for (let axis = 0; axis < 3; axis++) {
				let sum = 0;
				for (const other of ring)
					sum += smooth[other * 3 + axis] ?? 0;
				const here = smooth[id * 3 + axis] ?? 0;
				next[id * 3 + axis] = here + (sum / ring.length - here) * step;
			}
		});
		const done = next;
		next = smooth;
		smooth = done;
	}

	const heights = new Float64Array(count);
	firstOf.forEach((v, id) => {
		const nx = Number(normals[v * 3]);
		const ny = Number(normals[v * 3 + 1]);
		const nz = Number(normals[v * 3 + 2]);
		const length = Math.hypot(nx, ny, nz) || 1;
		const out = (Number(positions[v * 3]) - (smooth[id * 3] ?? 0)) * nx
			+ (Number(positions[v * 3 + 1]) - (smooth[id * 3 + 1] ?? 0)) * ny
			+ (Number(positions[v * 3 + 2]) - (smooth[id * 3 + 2] ?? 0)) * nz;
		heights[id] = Math.max(0, out / length);
	});

	// A high quantile rather than the maximum, so one stray vertex does not make every spine look short.
	const sorted = Float64Array.from(heights).sort();
	const top = sorted[Math.min(count - 1, Math.floor(count * tallest))] ?? 0;
	const result = new Float32Array(vertexCount);
	if (top <= 0)
		return result;

	for (let v = 0; v < vertexCount; v++)
		result[v] = Math.min(1, (heights[welded[v] ?? 0] ?? 0) / top);
	return result;
}
