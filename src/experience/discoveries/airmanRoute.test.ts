import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import type { RoutePoint } from "../types/ShelterScene";
import {
	alongRoute,
	approachFrom,
	type ClearGround,
	planAirmanRoute,
	routeLength,
	type RoutePosition,
	type TrailPoint,
} from "./airmanRoute";
import { innerRadius, shelterRadius } from "./shelterLayout";

const settings = defaultConfig.discoveries.airman;
// A straight trail running north along +z, a point each metre, with the spark on it.
const trail: TrailPoint[] = Array.from({ length: 41 }, (_, index) => ({ x: 0, z: index, forwardX: 0, forwardZ: 1 }));
const spark = { x: 0, z: 2 };
// A shelter 3 m east of the trail, 6 m beyond the spark, its opening turned west to the trail.
const shelter = { x: 3, z: 8, facing: Math.PI };
const open: ClearGround = () => true;

function planned(clear: ClearGround = open, path: readonly TrailPoint[] = trail): RoutePoint[] {
	const route = planAirmanRoute(shelter, spark, path, clear, settings);
	if (!route)
		throw new Error("Expected a route.");
	return route;
}

function crossing(route: readonly RoutePoint[]): RoutePoint {
	const point = route.at(-2);
	if (!point)
		throw new Error("Expected a crossing.");
	return point;
}

describe("planAirmanRoute", () => {
	it("comes in through a side window, lands inside and runs out of the opening", () => {
		const [approach, , landing, out] = planned();

		expect(approach?.x).toBeCloseTo(shelter.x);
		expect(Math.abs((approach?.z ?? 0) - shelter.z)).toBeCloseTo(approachFrom);
		expect(Math.hypot((landing?.x ?? 0) - shelter.x, (landing?.z ?? 0) - shelter.z)).toBeLessThan(innerRadius);
		expect(out?.x).toBeLessThan(shelter.x - shelterRadius);
	});

	it("comes in through the window on the far side from the spark, out of the dark beyond the shelter", () => {
		const [approach] = planned();

		expect(approach?.z).toBeGreaterThan(shelter.z);
	});

	it("comes in through the other window when something stands in the way of the first", () => {
		const blockedBeyond: ClearGround = (x, z) => !(Math.abs(x - shelter.x) < 1 && z > shelter.z + shelterRadius);
		const [approach] = planned(blockedBeyond);

		expect(approach?.z).toBeLessThan(shelter.z);
	});

	it("crosses the trail at least crossAhead beyond the spark", () => {
		const route = planned();

		expect(crossing(route).x).toBeCloseTo(0);
		expect(crossing(route).z - spark.z).toBeGreaterThanOrEqual(settings.crossAhead);
	});

	it("never passes behind the spark, between it and the visitor", () => {
		for (const point of planned())
			expect(point.z).toBeGreaterThan(spark.z);
	});

	it("runs on to the far side of the trail from the shelter", () => {
		const end = planned().at(-1);

		expect(end?.x).toBeLessThan(-settings.runDistance / 2);
	});

	it("keeps its run into the trees clear of anything in the way", () => {
		const trunk = (x: number, z: number): boolean => Math.hypot(x + 7, z - 10.5) > 1.5;
		const route = planned(trunk);
		const from = crossing(route);
		const to = route.at(-1) ?? from;

		for (let share = 0.1; share <= 1; share += 0.05)
			expect(trunk(from.x + (to.x - from.x) * share, from.z + (to.z - from.z) * share)).toBe(true);
	});

	it("runs along the trail's far edge when nothing beyond it is clear", () => {
		const onTrailOnly: ClearGround = (x) => Math.abs(x) < 0.5;
		const route = planned(onTrailOnly);
		const edge = crossing(route);
		const end = route.at(-1);

		expect(edge.x).toBeLessThan(0);
		expect(end?.x).toBeCloseTo(edge.x);
		expect(end?.z).toBeGreaterThan(edge.z);
	});

	it("gives no route when the trail ahead is too short to cross far enough beyond the spark", () => {
		expect(planAirmanRoute(shelter, spark, trail.slice(0, 5), open, settings)).toBeNull();
	});
});

describe("alongRoute", () => {
	const route: RoutePoint[] = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 4 }];
	const out: RoutePosition = { x: 0, z: 0, headingX: 0, headingZ: 0 };

	it("measures the whole route", () => {
		expect(routeLength(route)).toBeCloseTo(7);
	});

	it("finds the point and the heading part way along the second stretch", () => {
		alongRoute(route, 5, out);

		expect(out).toEqual({ x: 3, z: 2, headingX: 0, headingZ: 1 });
	});

	it("holds the figure at the end once it gets there", () => {
		alongRoute(route, 20, out);

		expect([out.x, out.z]).toEqual([3, 4]);
	});
});
