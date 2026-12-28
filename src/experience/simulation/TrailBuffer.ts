import type { ExperienceConfig } from "../config/schema";
import type { HeightField } from "../procedural/HeightField";
import { clamp } from "../shared/math";
import { RingBuffer } from "../shared/RingBuffer";
import { distanceVec3, type Vec3 } from "../shared/vec3";

type TrailSettings = ExperienceConfig["trail"];

interface TrailPoint {
	x: number;
	y: number;
	z: number;
	groundY: number;
	birth: number;
	energy: number;
}

function createPoint(): TrailPoint {
	return { x: 0, y: 0, z: 0, groundY: 0, birth: 0, energy: 0 };
}

function grown(points: RingBuffer<TrailPoint>, capacity: number): RingBuffer<TrailPoint> {
	const larger = new RingBuffer(capacity, createPoint);
	for (let i = 0; i < points.size; i++)
		Object.assign(larger.push(), points.get(i));
	return larger;
}

export interface TrailInput {
	position: Vec3;
	// From 0 to 1, how bright and wide a new point is.
	energy: number;
	time: number;
	ground: HeightField;
}

// Records where the spark has been. Points are spaced by distance, expire after the configured lifetime, and
// carry the movement energy at the time they were laid so faster movement draws a brighter, wider trail. The buffer
// only grows, so a quality step keeps the trail and a lower maximum just drops the oldest points.
export class TrailBuffer {
	private _points: RingBuffer<TrailPoint>;

	constructor(capacity: number) {
		this._points = new RingBuffer(capacity, createPoint);
	}

	get size(): number {
		return this._points.size;
	}

	get(index: number): TrailPoint {
		return this._points.get(index);
	}

	update(input: Readonly<TrailInput>, settings: TrailSettings): void {
		const { position, energy, time, ground } = input;
		if (settings.maxPoints > this._points.capacity)
			this._points = grown(this._points, settings.maxPoints);

		const newest = this._points.newest();
		if (!newest || distanceVec3(newest, position) >= settings.minSpacing) {
			const point = this._points.push();
			point.x = position.x;
			point.y = position.y;
			point.z = position.z;
			point.groundY = ground.heightAt(position.x, position.z) + settings.groundOffset;
			point.birth = time;
			point.energy = clamp(energy, 0, 1);
		}
		if (this._points.size > settings.maxPoints)
			this._points.dropOldest(this._points.size - settings.maxPoints);

		while (this._points.size > 0 && time - this._points.get(0).birth > settings.lifetime)
			this._points.dropOldest();
	}
}
