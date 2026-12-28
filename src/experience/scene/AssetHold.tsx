import { useEffect } from "react";
import { useExperience } from "./ExperienceContext";

// Keeps the asset library alive while its forest is mounted. It lives inside the canvas, so the release happens in the
// same commit that takes the old forest out of the scene, and its textures are never closed while they are still drawn.
export function AssetHold(): null {
	const { assets } = useExperience();

	useEffect(() => {
		assets.hold();
		return () => assets.release();
	}, [assets]);

	return null;
}
