import type { DiscoveryType } from "./Discovery";

// The one discovery the ?place URL parameter puts beside the trail at every pause, so it can be looked at in the forest.
// The spot is measured from where the camera comes to rest: metres ahead along its view, and metres to its right.
export interface FixedPlacement {
	type: DiscoveryType;
	ahead: number;
	side: number;
}
