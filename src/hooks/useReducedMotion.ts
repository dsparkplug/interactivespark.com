import { motionReduced, useComfortStore } from "@/comfort/comfortStore";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

// Whether to reduce motion: the visitor's comfort setting, or the system's setting while they follow it.
export function useReducedMotion(): boolean {
	const systemReduced = usePrefersReducedMotion();
	const motion = useComfortStore((state) => state.motion);
	return motionReduced(motion, systemReduced);
}
