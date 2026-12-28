import type { TorchBand } from "../experience/discoveries/placement";
import { lightShape } from "../experience/simulation/LightShape";

// A torch band every spot passes, dark now and lit everywhere once settled, for a test about the other placement rules.
export function openTorchBand(): TorchBand {
	const settled = { shape: lightShape(), glowIntensity: 1, beamIntensity: 0 };
	settled.shape.glowRadius = 1e6;
	return { now: { shape: lightShape(), glowIntensity: 0, beamIntensity: 0 }, before: null, settled, lit: 0.5, found: 0.5 };
}
