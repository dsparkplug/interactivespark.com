import { button, LevaPanel, useControls, useCreateStore } from "leva";
import { type ReactNode, useEffect, useState } from "react";
import settingDescriptions from "virtual:setting-descriptions";
import type { ConfigStore } from "../config/ConfigStore";
import { cloneDeep, deepMerge, getAtPath, isPlainObject, setAtPathCreating } from "../config/deepMerge";
import { ConfigLayerId } from "../config/resolveConfig";
import { ApplyMode, experienceConfigSchema } from "../config/schema";
import { useQualityLevel } from "../config/useConfigSelector";
import { buildTuningSchema } from "./buildTuningSchema";
import styles from "./TuningPanel.module.css";

interface TuningPanelProps {
	config: ConfigStore;
	onRestart: (developer: unknown) => void;
}

// What each setting would be without the developer layer, as the panel opens. Adaptive quality may change it later.
function presetDefaults(config: ConfigStore): unknown {
	const withQuality = deepMerge(config.getLayer(ConfigLayerId.Defaults), config.getLayer(ConfigLayerId.Quality));
	return deepMerge(withQuality, config.getLayer(ConfigLayerId.ReducedMotion));
}

function developerOverrides(config: ConfigStore): Record<string, unknown> {
	const layer = cloneDeep(config.getLayer(ConfigLayerId.Developer));
	return isPlainObject(layer) ? layer : {};
}

// Development aid loaded only with ?debug. Edits go to the developer configuration layer, or restart the forest with
// them for a setting it builds only once, and "Copy overrides" puts them on the clipboard as JSON ready to paste into
// experience.json. A restart mounts a new panel for the new forest. It also shows the quality level under the frame-rate
// monitor, since adaptive quality may change it at any time. An edit the resolver rejects, such as a minimum raised
// above its maximum, is reported and undone. The controls follow the configuration, so each shows the value in effect
// after a quality step or a rejected edit. The panel has its own leva store, because leva's shared one would keep the
// old values when a restart mounts a new panel.
export default function TuningPanel({ config, onRestart }: TuningPanelProps): ReactNode {
	const store = useCreateStore();
	const [paths] = useState(() => new Map<string, readonly string[]>());
	const [schema] = useState(() => ({
		...buildTuningSchema(experienceConfigSchema, {
			config: config.current,
			defaults: config.getLayer(ConfigLayerId.Defaults),
			presetDefaults: presetDefaults(config),
			descriptions: settingDescriptions,
			onChange: (path, value, apply) => {
				if (getAtPath(config.current, path) === value)
					return;

				const overrides = developerOverrides(config);
				setAtPathCreating(overrides, path, value);
				if (apply === ApplyMode.Restart) {
					onRestart(overrides);
					return;
				}

				const previous = config.getLayer(ConfigLayerId.Developer);
				config.forgetReported(ConfigLayerId.Developer, path.join("."));
				config.setLayer(ConfigLayerId.Developer, overrides);
				if (getAtPath(config.current, path) !== value)
					config.setLayer(ConfigLayerId.Developer, previous);
			},
			onControl: (key, path) => paths.set(key, path),
		}),
		"Copy overrides": button(() => {
			const overrides = JSON.stringify(developerOverrides(config), null, "\t");
			navigator.clipboard.writeText(overrides).catch((error: unknown) => {
				console.warn("The overrides could not be copied.", error);
			});
		}),
	}));

	const [, set] = useControls(() => schema, { store });
	useEffect(() => {
		const showCurrent = (): void => {
			set(Object.fromEntries([...paths].map(([key, path]) => [key, getAtPath(config.current, path)])));
		};
		showCurrent();
		return config.api.subscribe(showCurrent);
	}, [config, paths, set]);
	const level = useQualityLevel(config);

	return (
		<div data-overlay="">
			<LevaPanel store={store} collapsed={false} titleBar={{ title: "Tuning" }} />
			<p className={styles.quality} aria-hidden="true">Quality: {level}</p>
		</div>
	);
}
