import { BufferAttribute, type Material, Mesh, PlaneGeometry } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import type { GroundSurface } from "../procedural/GroundSurface";
import type { TrailLocation, TrailSample } from "../procedural/TrailCurve";
import type { TrailRange } from "../types/TrailRange";

type TerrainSettings = ExperienceConfig["terrain"];

// Where the trail winds, a stretch of it inside the patch can lie further along the trail than the patch reaches in a
// straight line from the camera. At the default winding the furthest found was 1.2 times.
const windingFactor = 1.3;
const trailScanStep = 0.5;
const locateWindow = 1.5;

// A square terrain patch that follows the camera. It snaps to a grid and re-samples heights only when the camera
// has moved far enough. Re-sampling is spread over several frames into staging arrays and swapped in at once, so
// the patch never stalls a frame; the old patch reaches well past the camera while the new one is prepared. A new
// resolution, as a quality step brings, is prepared the same way and swaps in a new geometry.
export class GroundGrid {
	readonly mesh: Mesh<PlaneGeometry, Material>;
	private readonly _ground: GroundSurface;
	private readonly _location: TrailLocation = { along: 0, lateral: 0 };
	private readonly _sample: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _size: number;
	private _resolution: number;
	private _nextResolution: number;
	private _nearestSquared: Float32Array;
	private _nearestAlong: Float32Array;
	private _heights: Float32Array;
	private _stagedMask: Float32Array;
	private _centreX = Number.NaN;
	private _centreZ = Number.NaN;
	private _nextX = 0;
	private _nextZ = 0;
	private _nextRow = -1;
	private _sink = Number.NaN;
	private _nextSink = 0;
	private readonly _sunk: TrailRange = { from: 0, to: 0 };

	// The patch starts as a single cell; the first follow builds it at the configured resolution.
	constructor(ground: GroundSurface, material: Material, size: number) {
		this._ground = ground;
		this._size = size;
		this._resolution = 1;
		this._nextResolution = 1;
		this._nearestSquared = new Float32Array(4);
		this._nearestAlong = new Float32Array(4);
		this._heights = new Float32Array(4);
		this._stagedMask = new Float32Array(4);
		this.mesh = new Mesh(createPatch(size, 1), material);
		this.mesh.frustumCulled = false;
		this.mesh.receiveShadow = false;
	}

	// The heights come from the ground surface, so the singletrack is cut into them, and a mask of the tread tells the
	// material where to draw bare dirt. Where the finer trail surface mesh draws the trail, the grid sinks a little
	// under it to stay hidden, and further under a jump, whose steep faces its coarse cells would otherwise cut
	// through. Beyond that mesh nothing would cover the sunk corridor, so there it stays level with the trail. A new
	// sink is sampled again like a re-centre. The first patch is built in one go, since nothing is on screen yet.
	follow(x: number, z: number, travelled: number, settings: TerrainSettings, covered: Readonly<TrailRange>): void {
		const first = Number.isNaN(this._centreX);
		const sink = settings.groundSink;
		if (this._nextRow < 0) {
			const snap = settings.recentreDistance;
			const centreX = Math.round(x / snap) * snap;
			const centreZ = Math.round(z / snap) * snap;
			const unchanged = centreX === this._centreX && centreZ === this._centreZ
				&& settings.gridResolution === this._resolution && sink === this._sink;
			if (unchanged)
				return;

			this._nextX = centreX;
			this._nextZ = centreZ;
			this._nextRow = 0;
			this._nextSink = sink;
			this._sunk.from = covered.from;
			this._sunk.to = covered.to;
			this.prepareResolution(settings.gridResolution);
			// The patch's far corner is half its diagonal from its centre, which snapping puts within a re-centre of the camera.
			const reach = (this._size * Math.SQRT1_2 + snap) * windingFactor;
			this.findNearTrail(travelled - reach, travelled + reach);
			if (!first)
				return;
		}

		const rows = this._nextResolution + 1;
		const rowsPerFrame = first ? rows : Math.ceil(rows / settings.recentreFrames);
		const lastRow = Math.min(rows, this._nextRow + rowsPerFrame);
		this.sampleRows(this._nextRow, lastRow);
		this._nextRow = lastRow;
		if (lastRow === rows)
			this.commit();
	}

	dispose(): void {
		this.mesh.geometry.dispose();
	}

	private prepareResolution(resolution: number): void {
		if (resolution === this._nextResolution)
			return;

		const count = (resolution + 1) * (resolution + 1);
		this._nextResolution = resolution;
		this._nearestSquared = new Float32Array(count);
		this._nearestAlong = new Float32Array(count);
		this._heights = new Float32Array(count);
		this._stagedMask = new Float32Array(count);
	}

	private sampleRows(firstRow: number, lastRow: number): void {
		const profile = this._ground.profile;
		const columns = this._nextResolution + 1;
		const step = this._size / this._nextResolution;
		const originX = this._nextX - this._size / 2;
		const originZ = this._nextZ - this._size / 2;
		for (let row = firstRow; row < lastRow; row++) {
			const worldZ = originZ + row * step;
			for (let column = 0; column < columns; column++) {
				const i = row * columns + column;
				const worldX = originX + column * step;
				const along = this._nearestAlong[i] ?? Number.NaN;
				if (Number.isNaN(along)) {
					this._heights[i] = this._ground.terrain.heightAt(worldX, worldZ);
					this._stagedMask[i] = 0;
				} else {
					const height = this._ground.groundHeightAt(worldX, worldZ, along - locateWindow, along + locateWindow, this._location);
					const sunk = this._location.along >= this._sunk.from && this._location.along <= this._sunk.to;
					const depth = sunk ? this._nextSink + profile.jumpRelief(this._location.along) : 0;
					this._heights[i] = height - depth * profile.corridorMask(this._location.lateral);
					this._stagedMask[i] = profile.treadMask(this._location.lateral);
				}
			}
		}
	}

	// Swaps the staged patch in. Normals come from the height grid's slopes. The uv is world position in metres, so
	// photographic textures line up across re-centring.
	private commit(): void {
		if (this._nextResolution !== this._resolution) {
			this.mesh.geometry.dispose();
			this.mesh.geometry = createPatch(this._size, this._nextResolution);
			this._resolution = this._nextResolution;
		}

		const geometry = this.mesh.geometry;
		const trailMask = geometry.getAttribute("trailMask");
		const position = geometry.getAttribute("position");
		const normal = geometry.getAttribute("normal");
		const uv = geometry.getAttribute("uv");
		const columns = this._nextResolution + 1;
		const step = this._size / this._nextResolution;
		const originX = this._nextX - this._size / 2;
		const originZ = this._nextZ - this._size / 2;
		const heights = this._heights;
		for (let row = 0; row < columns; row++) {
			const above = Math.max(0, row - 1) * columns;
			const below = Math.min(this._nextResolution, row + 1) * columns;
			const rowSpan = (Math.min(this._nextResolution, row + 1) - Math.max(0, row - 1)) * step;
			for (let column = 0; column < columns; column++) {
				const i = row * columns + column;
				const left = row * columns + Math.max(0, column - 1);
				const right = row * columns + Math.min(this._nextResolution, column + 1);
				const columnSpan = (Math.min(this._nextResolution, column + 1) - Math.max(0, column - 1)) * step;
				const slopeX = ((heights[right] ?? 0) - (heights[left] ?? 0)) / columnSpan;
				const slopeZ = ((heights[below + column] ?? 0) - (heights[above + column] ?? 0)) / rowSpan;
				const length = Math.hypot(slopeX, 1, slopeZ);
				position.setY(i, heights[i] ?? 0);
				normal.setXYZ(i, -slopeX / length, 1 / length, -slopeZ / length);
				uv.setXY(i, originX + column * step, -(originZ + row * step));
			}
		}
		trailMask.array.set(this._stagedMask);

		position.needsUpdate = true;
		normal.needsUpdate = true;
		uv.needsUpdate = true;
		trailMask.needsUpdate = true;
		this._centreX = this._nextX;
		this._centreZ = this._nextZ;
		this._sink = this._nextSink;
		this.mesh.position.set(this._centreX, 0, this._centreZ);
		this._nextRow = -1;
	}

	// Marks the vertices within the profile's reach of the trail and roughly where along it each is nearest, by
	// walking the trail and visiting only the vertices around each step. Everywhere else is natural terrain, so
	// only this small share of the grid needs locating precisely against the trail.
	private findNearTrail(from: number, to: number): void {
		this._nearestSquared.fill(Number.POSITIVE_INFINITY);
		this._nearestAlong.fill(Number.NaN);
		const columns = this._nextResolution + 1;
		const step = this._size / this._nextResolution;
		const originX = this._nextX - this._size / 2;
		const originZ = this._nextZ - this._size / 2;
		for (let along = Math.max(0, from); along <= to; along += trailScanStep) {
			const sample = this._ground.trail.sample(along, this._sample);
			const reach = this._ground.profile.reach(along) + step;
			const firstColumn = Math.max(0, Math.floor((sample.x - reach - originX) / step));
			const lastColumn = Math.min(this._nextResolution, Math.ceil((sample.x + reach - originX) / step));
			const firstRow = Math.max(0, Math.floor((sample.z - reach - originZ) / step));
			const lastRow = Math.min(this._nextResolution, Math.ceil((sample.z + reach - originZ) / step));
			for (let row = firstRow; row <= lastRow; row++) {
				const dz = originZ + row * step - sample.z;
				for (let column = firstColumn; column <= lastColumn; column++) {
					const dx = originX + column * step - sample.x;
					const squared = dx * dx + dz * dz;
					const index = row * columns + column;
					if (squared < reach * reach && squared < (this._nearestSquared[index] ?? 0)) {
						this._nearestSquared[index] = squared;
						this._nearestAlong[index] = along;
					}
				}
			}
		}
	}
}

function createPatch(size: number, resolution: number): PlaneGeometry {
	const geometry = new PlaneGeometry(size, size, resolution, resolution);
	geometry.rotateX(-Math.PI / 2);
	geometry.setAttribute("trailMask", new BufferAttribute(new Float32Array(geometry.getAttribute("position").count), 1));
	return geometry;
}
