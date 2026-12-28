import type { DiscoveryType } from "./Discovery";

// What the visitor found on earlier visits, kept in the saved tally, which the rarest discoveries wait on.
export interface PastFinds {
	found: number;
	// The bus shelter scenes found, and how many discoveries had been found when the last of them was.
	shelters: readonly DiscoveryType[];
	shelterFoundAt: number | null;
}

export const noPastFinds: PastFinds = { found: 0, shelters: [], shelterFoundAt: null };
