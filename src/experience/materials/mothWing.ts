import { abs, dot, float, length, mx_noise_float, sin, smoothstep, vec2, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";

export interface WingPattern {
	// Multiplies the moth's colour.
	shade: Node<"float">;
	// 1 on the wing and 0 where its outline is cut away.
	cover: Node<"float">;
}

// The wing's corners as the moth's geometry spreads them, in spans: its head, tail and wing tip.
const tail = vec2(-0.18, 0);
const tip = vec2(-0.08, 0.5);
const edge = tip.sub(tail);
// Into the wing from its trailing edge.
const inward = vec2(0.5, -0.1).normalize();
const bodyHalfWidth = 0.045;
const streakStart = vec2(0.05, 0.08);
const streakEnd = vec2(-0.05, 0.38);
const roundSpot = vec2(0.06, 0.17);
const roundRadius = 0.03;
const kidneySpot = vec2(-0.01, 0.28);
const kidneyRadius = 0.036;
const ringWidth = 0.012;
const bowDepth = 0.035;
const scallopDepth = 0.01;
const scallops = 40;
const fringeWidth = 0.035;
const scaleDetail = 45;

function toSegment(point: Node<"vec2">, start: Node<"vec2">, end: Node<"vec2">): Node<"float"> {
	const along = end.sub(start);
	const share = dot(point.sub(start), along).div(dot(along, along)).clamp(0, 1);
	return length(point.sub(start.add(along.mul(share))));
}

// A ringed spot: paler inside, with a dark rim.
function spot(point: Node<"vec2">, centre: Node<"vec2">, radius: number): Node<"float"> {
	const distance = length(point.sub(centre));
	const pale = float(1).sub(smoothstep(radius * 0.5, radius - ringWidth, distance)).mul(0.25);
	const rim = smoothstep(radius - ringWidth, radius, distance).mul(float(1).sub(smoothstep(radius, radius + ringWidth, distance)));
	return float(1).add(pale).sub(rim.mul(0.45));
}

// The markings of a Bogong moth's forewing, drawn from where a point lies on the spread wing, and a curved, scalloped
// trailing edge, so the two triangles of each moth read as a dusty wing rather than flat card. `seed` varies the
// mottling from moth to moth.
export function wingPattern(wing: Node<"vec2">, seed: Node<"float">): WingPattern {
	const point = vec2(wing.x, abs(wing.y));
	const fromTail = point.sub(tail);
	const alongEdge = dot(fromTail, edge).div(dot(edge, edge)).clamp(0, 1);
	const intoWing = dot(fromTail, inward);
	const cut = sin(alongEdge.mul(Math.PI)).mul(bowDepth).add(sin(alongEdge.mul(scallops)).mul(0.5).add(0.5).mul(scallopDepth));
	const cover = smoothstep(cut, cut.add(0.004), intoWing);

	const scales = mx_noise_float(vec3(point.mul(scaleDetail), seed.mul(17))).mul(0.3).add(0.85);
	const streak = float(1).sub(float(1).sub(smoothstep(0.02, 0.05, toSegment(point, streakStart, streakEnd))).mul(0.35));
	const fringe = smoothstep(cut, cut.add(fringeWidth), intoWing);
	const border = float(1.25).sub(fringe.mul(0.25)).sub(float(1).sub(smoothstep(cut, cut.add(0.01), intoWing)).mul(0.5));
	const body = float(1).sub(float(1).sub(smoothstep(bodyHalfWidth * 0.6, bodyHalfWidth, point.y)).mul(0.3));
	const spots = spot(point, roundSpot, roundRadius).mul(spot(point, kidneySpot, kidneyRadius));
	const shade = scales.mul(streak).mul(spots).mul(border).mul(body);
	return { shade, cover };
}
