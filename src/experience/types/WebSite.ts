import type { RootInstance, TreeInstance } from "./ForestChunk";

interface Point {
	x: number;
	y: number;
	z: number;
}

// Where one of the threads that hold a web up meets the drawn wood. An end on the trunk records its share of the tree's
// height, which sets how far it sways. An end on a stub never sways, so its share is 0.
export interface WebEnd extends Point {
	sway: number;
}

// Somewhere a spider's web can hang: the corner between a dead stub and its trunk. The web lies in the vertical plane
// through its hub that `facing` looks square out of, in the same sense as an anchor's. `radius` is the distance from
// the hub to the nearest edge of the space between its supports. The ends go round the hub in order: the stub's tip,
// two more on the stub, and three down the trunk.
export interface WebSite {
	hub: Point;
	facing: number;
	radius: number;
	ends: readonly [WebEnd, WebEnd, WebEnd, WebEnd, WebEnd, WebEnd];
	// Room kept between the web and everything but its own supports, for its movement and the spider.
	clearance: number;
	perch: RootInstance;
	tree: TreeInstance;
	seed: number;
}
