import { type ReactNode, useRef } from "react";
import type { FogExp2 } from "three/webgpu";
import { useConfigSelector } from "../config/useConfigSelector";
import { setColour } from "../shared/colour";
import { useExperience } from "./ExperienceContext";
import { useSafeFrame } from "./useSafeFrame";

// three keys every material's fog node on the fog object, so the fog is made once and updated in place. A new fog
// object would rebuild every shader in the scene. The frame callback sets its real colour before the first render.
const fogArgs: [string] = ["#000000"];

export function Atmosphere(): ReactNode {
	const { config } = useExperience();
	const background = useConfigSelector(config, (current) => current.palette.background);
	const fog = useRef<FogExp2>(null);

	useSafeFrame(() => {
		const current = config.current;
		if (fog.current) {
			setColour(fog.current.color, current.palette.fog);
			fog.current.density = current.atmosphere.fogDensity;
		}
	});

	return (
		<>
			<color attach="background" args={[background]} />
			<fogExp2 ref={fog} attach="fog" args={fogArgs} />
		</>
	);
}
