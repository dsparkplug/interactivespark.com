import { attribute, uniform } from "three/tsl";
import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	Color,
	DoubleSide,
	DynamicDrawUsage,
	Mesh,
	MeshBasicNodeMaterial,
	type Vector3,
} from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import { smoothstep } from "../shared/smoothstep";
import type { Vec3 } from "../shared/vec3";
import type { TrailBuffer } from "../simulation/TrailBuffer";

type TrailSettings = ExperienceConfig["trail"];

// A camera-facing ribbon through the trail points. The geometry is sized once for the maximum point count and
// rewritten in place every frame.
export class TrailRibbon {
	readonly mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;
	readonly capacity: number;
	private readonly _positions: Float32Array;
	private readonly _shade: Float32Array;
	private readonly _positionAttribute: BufferAttribute;
	private readonly _shadeAttribute: BufferAttribute;
	private readonly _colour = uniform(new Color());
	private readonly _maxIntensity = uniform(1);

	constructor(capacity: number) {
		this.capacity = capacity;
		this._positions = new Float32Array(capacity * 2 * 3);
		this._shade = new Float32Array(capacity * 2 * 2);
		this._positionAttribute = new BufferAttribute(this._positions, 3);
		this._shadeAttribute = new BufferAttribute(this._shade, 2);
		this._positionAttribute.setUsage(DynamicDrawUsage);
		this._shadeAttribute.setUsage(DynamicDrawUsage);

		const indices = new Uint16Array(Math.max(0, capacity - 1) * 6);
		for (let i = 0; i < capacity - 1; i++) {
			const a = i * 2;
			indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
		}

		const geometry = new BufferGeometry();
		geometry.setAttribute("position", this._positionAttribute);
		geometry.setAttribute("trailShade", this._shadeAttribute);
		geometry.setIndex(new BufferAttribute(indices, 1));
		geometry.setDrawRange(0, 0);

		// Seen end-on behind the spark, the ribbon's triangles are slivers, and multisampling can evaluate the shade
		// outside them, extrapolated to thousands. Bloom spreads such a pixel into a flash, so the shade is clamped.
		const shade = attribute("trailShade", "vec2");
		const material = new MeshBasicNodeMaterial();
		material.colorNode = this._colour.mul(shade.x.clamp(0, this._maxIntensity));
		material.opacityNode = shade.y.clamp(0, 1);
		material.transparent = true;
		material.depthWrite = false;
		material.blending = AdditiveBlending;
		material.side = DoubleSide;
		material.toneMapped = false;

		this.mesh = new Mesh(geometry, material);
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 3;
		// WebGPU warns about an indexed draw of no indices, so an empty mesh is hidden rather than drawn.
		this.mesh.visible = false;
	}

	update(
		trail: TrailBuffer,
		sparkEnd: Readonly<Vec3>,
		cameraPosition: Vector3,
		time: number,
		settings: TrailSettings,
		lit: number,
	): void {
		// The ribbon is added to the scene, so dimming its colour fades it, as the spark's light is smothered.
		setColour(this._colour.value, settings.colour).multiplyScalar(lit);
		this._maxIntensity.value = settings.intensityMax;
		const count = Math.min(trail.size, settings.maxPoints, this.capacity - 1);
		const total = count + 1;
		this.mesh.visible = count >= 1;
		if (count < 1)
			return;

		for (let i = 0; i < total; i++) {
			const isHead = i === count;
			const point = isHead ? null : trail.get(trail.size - count + i);
			const age = point ? time - point.birth : 0;
			const sink = point ? smoothstep(0, 1, age / settings.sinkTime) : 0;
			const x = point ? point.x : sparkEnd.x;
			const z = point ? point.z : sparkEnd.z;
			const y = point ? point.y + (point.groundY - point.y) * sink : sparkEnd.y;

			const neighbour = Math.min(total - 1, i + 1);
			const previous = Math.max(0, i - 1);
			const tx = this.pointX(trail, count, neighbour, sparkEnd) - this.pointX(trail, count, previous, sparkEnd);
			const tz = this.pointZ(trail, count, neighbour, sparkEnd) - this.pointZ(trail, count, previous, sparkEnd);
			const vx = cameraPosition.x - x;
			const vz = cameraPosition.z - z;
			const vy = cameraPosition.y - y;
			let sx = tz * vy;
			let sy = tx * vz - tz * vx;
			let sz = -tx * vy;
			const length = Math.hypot(sx, sy, sz) || 1;
			sx /= length;
			sy /= length;
			sz /= length;

			const life = point ? 1 - age / settings.lifetime : 1;
			const energy = point ? point.energy : 1;
			const along = i / count;
			const width = (settings.widthMin + (settings.widthMax - settings.widthMin) * energy) * Math.max(0.15, along);
			const intensity = settings.intensityMin + (settings.intensityMax - settings.intensityMin) * energy;
			const alpha = Math.max(0, life) * along * smoothstep(0, 1, energy * 3);

			const base = i * 6;
			this._positions[base] = x + sx * width;
			this._positions[base + 1] = y + sy * width;
			this._positions[base + 2] = z + sz * width;
			this._positions[base + 3] = x - sx * width;
			this._positions[base + 4] = y - sy * width;
			this._positions[base + 5] = z - sz * width;

			const shadeBase = i * 4;
			this._shade[shadeBase] = intensity;
			this._shade[shadeBase + 1] = alpha;
			this._shade[shadeBase + 2] = intensity;
			this._shade[shadeBase + 3] = alpha;
		}

		this._positionAttribute.needsUpdate = true;
		this._shadeAttribute.needsUpdate = true;
		this.mesh.geometry.setDrawRange(0, count * 6);
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}

	private pointX(trail: TrailBuffer, count: number, index: number, head: Readonly<Vec3>): number {
		return index === count ? head.x : trail.get(trail.size - count + index).x;
	}

	private pointZ(trail: TrailBuffer, count: number, index: number, head: Readonly<Vec3>): number {
		return index === count ? head.z : trail.get(trail.size - count + index).z;
	}
}
