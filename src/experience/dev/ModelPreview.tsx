import { type ReactNode, useEffect, useState } from "react";
import { useDiscoveryAssetsReady } from "../discoveries/useDiscoveryAssetsReady";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { DiscoveryType } from "../types/Discovery";
import type { ModelPreviewChoice } from "../types/ExperienceParams";
import { type PreviewOptions, PreviewStage } from "./PreviewStage";

interface ModelPreviewProps extends PreviewOptions {
	preview: ModelPreviewChoice;
}

const previewTypes = Object.values(DiscoveryType);

// Development aid (?preview=all or ?preview=<type>, with ?scale=<list>, ?eyeshine=0 and ?threat): discovery models on a lit
// grid, each with a red arrow along +X, the direction the placement code treats as the model's forward. A single type
// stands in a row, one copy per scale, framed to fill the view. Use it to set a model's yaw, size and lean in the
// registry, or to choose a scale range. Models that are still loading appear as they arrive.
export default function ModelPreview({ preview, ...options }: ModelPreviewProps): ReactNode {
	const { sparkField, assets, config } = useExperience();
	const [stage] = useState(() => new PreviewStage(
		preview.all ? previewTypes : [preview.type],
		options,
		config.current.discoveries,
	));

	useEffect(() => () => stage.dispose(), [stage]);

	useDiscoveryAssetsReady(previewTypes, (type, variant) => stage.markReady(type, variant));

	useSafeFrame((state) => stage.update(sparkField, assets, config.current, state.camera, state.clock.elapsedTime));

	return (
		<>
			<color attach="background" args={["#20242c"]} />
			<hemisphereLight args={["#dde6ff", "#40352a", 1.6]} />
			<directionalLight position={[3, 6, 5]} intensity={2.2} />
			<primitive object={stage.group} />
		</>
	);
}
