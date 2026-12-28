import { clamp } from "../shared/math";
import { createNoise1D, fbm1D, type Noise1D } from "./noise";

export interface TrailCurveSettings {
	windingAmount: number;
	windingFrequency: number;
	sampleSpacing: number;
}

export interface TrailSample {
	x: number;
	z: number;
	heading: number;
}

// Where a point lies relative to the trail: how far along it, and how far to its right (negative is left).
export interface TrailLocation {
	along: number;
	lateral: number;
}

const curvatureSpan = 1;
// Where the trail winds back, two things near each other can be this far apart along it, up to the most winding trail
// that the settings allow.
export const windingReach = 40;

// The point `lateral` metres to the right of a trail sample (negative is left), keeping the sample's heading. It may
// write into the sample it reads.
export function besideSample(sample: Readonly<TrailSample>, lateral: number, out: TrailSample): TrailSample {
	const heading = sample.heading;
	out.x = sample.x + Math.cos(heading) * lateral;
	out.z = sample.z + Math.sin(heading) * lateral;
	out.heading = heading;
	return out;
}

// An endless, deterministic trail in the XZ plane. Heading is a noise function of distance, integrated lazily
// into a sample array that grows as the traveller moves forward. Heading 0 points down -Z. The samples are not capped,
// because they take about 48 bytes a metre, so even a very long visit keeps them small.
export class TrailCurve {
	private readonly _noise: Noise1D;
	private readonly _settings: TrailCurveSettings;
	private readonly _xs: number[] = [0];
	private readonly _zs: number[] = [0];
	private readonly _headings: number[];
	private readonly _before: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _after: TrailSample = { x: 0, z: 0, heading: 0 };

	constructor(seed: number, settings: TrailCurveSettings) {
		this._noise = createNoise1D(seed);
		this._settings = { ...settings };
		this._headings = [this.headingAt(0)];
	}

	sample(distance: number, out: TrailSample): TrailSample {
		const position = Math.max(0, distance) / this._settings.sampleSpacing;
		const index = Math.floor(position);
		this.ensure(index + 1);

		const t = position - index;
		out.x = this.at(this._xs, index) + (this.at(this._xs, index + 1) - this.at(this._xs, index)) * t;
		out.z = this.at(this._zs, index) + (this.at(this._zs, index + 1) - this.at(this._zs, index)) * t;
		out.heading = this.at(this._headings, index) + (this.at(this._headings, index + 1) - this.at(this._headings, index)) * t;
		return out;
	}

	// Rate of turning in radians per metre; positive turns right.
	curvatureAt(distance: number): number {
		const before = this.sample(Math.max(0, distance - curvatureSpan), this._before).heading;
		const after = this.sample(distance + curvatureSpan, this._after).heading;
		return (after - before) / (2 * curvatureSpan);
	}

	// Finds the nearest point of the trail between two trail distances, measured to the polyline through its samples,
	// and reports the point's position in trail coordinates.
	locate(x: number, z: number, from: number, to: number, out: TrailLocation): TrailLocation {
		this.nearestSquared(x, z, from, to, out);
		return out;
	}

	// Shortest horizontal distance from a point to the trail between two trail distances.
	distanceTo(x: number, z: number, from: number, to: number): number {
		return Math.sqrt(this.nearestSquared(x, z, from, to, null));
	}

	// The point `lateral` metres to the right of the trail at a distance along it (negative is left), with the trail's
	// heading there.
	pointAt(along: number, lateral: number, out: TrailSample): TrailSample {
		return besideSample(this.sample(along, out), lateral, out);
	}

	private nearestSquared(x: number, z: number, from: number, to: number, out: TrailLocation | null): number {
		const spacing = this._settings.sampleSpacing;
		const first = Math.max(0, Math.floor(from / spacing));
		const last = Math.max(first + 1, Math.ceil(to / spacing));
		this.ensure(last);

		let best = Number.POSITIVE_INFINITY;
		let ax = this.at(this._xs, first);
		let az = this.at(this._zs, first);
		for (let i = first + 1; i <= last; i++) {
			const bx = this.at(this._xs, i);
			const bz = this.at(this._zs, i);
			const dx = bx - ax;
			const dz = bz - az;
			const lengthSquared = dx * dx + dz * dz;
			const t = lengthSquared > 0 ? clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1) : 0;
			const ex = ax + dx * t - x;
			const ez = az + dz * t - z;
			const squared = ex * ex + ez * ez;
			if (squared < best) {
				best = squared;
				if (out) {
					const length = Math.sqrt(lengthSquared) || 1;
					out.along = (i - 1 + t) * spacing;
					out.lateral = ((x - ax) * -dz + (z - az) * dx) / length;
				}
			}
			ax = bx;
			az = bz;
		}
		return best;
	}

	private headingAt(distance: number): number {
		return fbm1D(this._noise, distance * this._settings.windingFrequency, 3) * this._settings.windingAmount;
	}

	private ensure(index: number): void {
		const spacing = this._settings.sampleSpacing;
		while (this._xs.length <= index) {
			const last = this._xs.length - 1;
			const heading = this.at(this._headings, last);
			this._xs.push(this.at(this._xs, last) + Math.sin(heading) * spacing);
			this._zs.push(this.at(this._zs, last) - Math.cos(heading) * spacing);
			this._headings.push(this.headingAt((last + 1) * spacing));
		}
	}

	private at(values: number[], index: number): number {
		const value = values[index];
		if (value === undefined)
			throw new RangeError(`Trail sample ${index} has not been generated.`);

		return value;
	}
}
