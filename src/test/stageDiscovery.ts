import type { DiscoveryDirector } from "../experience/simulation/DiscoveryDirector";
import type { ActiveDiscovery } from "../experience/types/Discovery";

// Changes the director's discovery to stage a scene that travelling and pointing could not set up exactly. The
// director hands out a read-only view, so this is the one place the tests change its discovery.
export function stageDiscovery(director: DiscoveryDirector, changes: Partial<ActiveDiscovery>): Readonly<ActiveDiscovery> {
	const active = director.active;
	if (!active)
		throw new Error("Expected an active discovery to stage.");
	return Object.assign(active, changes);
}
