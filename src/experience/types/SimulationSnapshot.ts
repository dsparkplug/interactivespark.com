import type { DiscoveryOrigin, DiscoveryPhase, DiscoveryType } from "./Discovery";
import type { MovementState } from "./MovementState";
import type { ScreenPoint } from "./ScreenPoint";

export interface SimulationSnapshot {
	movementState: MovementState;
	stillTime: number;
	pointerSpeed: number;
	guide: number;
	approachFactor: number;
	braking: boolean;
	riding: boolean;
	travelDistance: number;
	furthestDistance: number;
	travelSpeed: number;
	// The torch, in metres and the beam's full width in degrees.
	light: { glowRadius: number; beamAngle: number };
	sparkHeightAboveGround: number;
	airborne: boolean;
	pulseActive: boolean;
	pulseCount: number;
	trailPoints: number;
	discovery: {
		type: DiscoveryType;
		origin: DiscoveryOrigin;
		phase: DiscoveryPhase;
		revealed: boolean;
		// From the spark to the point half the scale above the anchor (bodyCentre in discoveries/reach.ts).
		distance: number;
		// That same point on screen, in the pointer's units, or null while it is behind the camera.
		screen: ScreenPoint | null;
	} | null;
	discoveriesFound: number;
	// How far the light is put out, from 0 to 1, as by the Yowie.
	smother: number;
	// Successful rolls for each origin that ended without placing anything.
	placementFailures: Record<DiscoveryOrigin, number>;
	investigating: boolean;
	eyeshine: number;
	flyerActive: boolean;
}
