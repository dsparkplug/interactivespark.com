import type { ReactNode } from "react";
import { DiscoveryLayer } from "../discoveries/DiscoveryLayer";
import { AmbientLifeLayer } from "../environment/AmbientLifeLayer";
import { Backdrop } from "../environment/Backdrop";
import { Forest } from "../environment/Forest";
import { Ground } from "../environment/Ground";
import { NativePlants } from "../environment/NativePlants";
import { AmbientParticles } from "../particles/AmbientParticles";
import { Spark } from "../spark/Spark";
import { SparkTrail } from "../spark/SparkTrail";
import { AdaptiveQuality } from "./AdaptiveQuality";
import { Atmosphere } from "./Atmosphere";
import { CameraController } from "./CameraController";
import { useExperience } from "./ExperienceContext";
import { Lighting } from "./Lighting";
import { PostProcessing } from "./PostProcessing";
import { SimulationDriver } from "./SimulationDriver";

export function ForestScene(): ReactNode {
	const { adaptiveQuality } = useExperience();

	return (
		<>
			<SimulationDriver />
			<AdaptiveQuality enabled={adaptiveQuality} />
			<CameraController />
			<Atmosphere />
			<Lighting />
			<Backdrop />
			<Ground />
			<Forest />
			<NativePlants />
			<DiscoveryLayer />
			<AmbientLifeLayer />
			<AmbientParticles />
			<SparkTrail />
			<Spark />
			<PostProcessing />
		</>
	);
}
