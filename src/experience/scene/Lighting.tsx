import { type ReactNode, useEffect, useMemo, useRef } from "react";
import type { DirectionalLight, HemisphereLight } from "three/webgpu";
import { moonDirection } from "../environment/backdropGeometry";
import { FireLight } from "../materials/FireLight";
import { ShapedLight } from "../materials/ShapedLight";
import { setColour } from "../shared/colour";
import { vec3 } from "../shared/vec3";
import { useExperience } from "./ExperienceContext";
import { useSafeFrame } from "./useSafeFrame";

const moonDistance = 50;
const direction = vec3();

// One shaped light carries the spark's torch, a glow and a beam thrown from the spark, so anything in the scene is
// lit by it. A fire light, dark until something burns, carries the light of a fire such as the burning airman's.
// Ambient and moonlight stay very low so the forest exists only as faint silhouettes beyond it.
export function Lighting(): ReactNode {
	const { simulation, config, sparkField } = useExperience();
	const shaped = useMemo(() => new ShapedLight(sparkField), [sparkField]);
	const fire = useMemo(() => new FireLight(sparkField), [sparkField]);
	const ambient = useRef<HemisphereLight>(null);
	const moon = useRef<DirectionalLight>(null);

	useEffect(() => () => shaped.dispose(), [shaped]);
	useEffect(() => () => fire.dispose(), [fire]);

	useSafeFrame(() => {
		const current = config.current;
		const settings = current.light;
		const origin = simulation.light.shape.origin;
		shaped.position.set(origin.x, origin.y, origin.z);

		if (ambient.current) {
			ambient.current.intensity = settings.ambientIntensity;
			setColour(ambient.current.color, settings.ambientColour);
		}

		const moonLight = moon.current;
		if (moonLight) {
			const rig = simulation.rig.position;
			moonLight.intensity = settings.moonIntensity;
			setColour(moonLight.color, settings.moonColour);
			moonDirection(current.backdrop.moonAzimuth, current.backdrop.moonElevation, direction);
			moonLight.position.set(
				rig.x + direction.x * moonDistance,
				rig.y + direction.y * moonDistance,
				rig.z + direction.z * moonDistance,
			);
			moonLight.target.position.set(rig.x, rig.y, rig.z);
			moonLight.target.updateMatrixWorld();
		}
	});

	return (
		<>
			<primitive object={shaped} />
			<primitive object={fire} />
			<hemisphereLight ref={ambient} groundColor="#000000" />
			<directionalLight ref={moon} />
		</>
	);
}
