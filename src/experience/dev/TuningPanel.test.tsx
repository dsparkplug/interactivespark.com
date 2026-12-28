import { act, render, screen } from "@testing-library/react";
import type { useCreateStore } from "leva";
import { describe, expect, it, vi } from "vitest";
import { ConfigStore } from "../config/ConfigStore";
import defaults from "../config/experience.json";
import { type ConfigIssue, ConfigLayerId } from "../config/resolveConfig";
import { QualityLevel } from "../types/QualityLevel";
import TuningPanel from "./TuningPanel";

type Store = ReturnType<typeof useCreateStore>;

const panel = vi.hoisted(() => ({ store: undefined as Store | undefined }));

// Everything but the drawing of the panel is leva's own, so the tests see how its controls behave.
vi.mock("leva", async (importActual) => ({
	...await importActual<object>(),
	LevaPanel: ({ store }: { store: Store }) => {
		panel.store = store;
		return null;
	},
}));

function shown(group: string, key: string): unknown {
	return panel.store?.get(`${group}.${group}_${key}`);
}

function change(group: string, key: string, value: unknown): void {
	act(() => panel.store?.setValueAtPath(`${group}.${group}_${key}`, value, true));
}

interface MountOptions {
	onIssues?: (issues: ConfigIssue[]) => void;
	reducedMotion?: boolean;
}

function mountPanel({ onIssues, reducedMotion = false }: MountOptions = {}): {
	config: ConfigStore;
	onRestart: ReturnType<typeof vi.fn>;
	unmount: () => void;
} {
	const developer = { light: { expandRate: 3 } };
	const config = new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion, developer, onIssues });
	const onRestart = vi.fn();
	const { unmount } = render(<TuningPanel config={config} onRestart={onRestart} />);
	return { config, onRestart, unmount };
}

describe("TuningPanel", () => {
	it("restarts the forest with every override kept when a setting it builds once changes", () => {
		const { config, onRestart } = mountPanel();

		change("terrain", "amplitude", 2);

		expect(onRestart).toHaveBeenCalledWith({ light: { expandRate: 3 }, terrain: { amplitude: 2 } });
		expect(config.current.terrain.amplitude).toBe(defaults.terrain.amplitude);
	});

	it("ignores the value leva reports for each control as it mounts, so the panel does not restart the forest", () => {
		const { config, onRestart } = mountPanel();

		expect(shown("terrain", "amplitude")).toBe(defaults.terrain.amplitude);
		expect(onRestart).not.toHaveBeenCalled();
		expect(config.getLayer(ConfigLayerId.Developer)).toEqual({ light: { expandRate: 3 } });
	});

	it("applies a live setting to the running forest without a restart", () => {
		const { config, onRestart } = mountPanel();

		change("light", "contractRate", 4);

		expect(onRestart).not.toHaveBeenCalled();
		expect(config.getLayer(ConfigLayerId.Developer)).toEqual({ light: { expandRate: 3, contractRate: 4 } });
		expect(config.current.light.contractRate).toBe(4);
	});

	it("undoes an edit the resolver rejects and moves its control back to the value in effect", () => {
		const { config } = mountPanel();

		change("trees", "heightMin", defaults.trees.heightMax + 5);

		expect(config.getLayer(ConfigLayerId.Developer)).toEqual({ light: { expandRate: 3 } });
		expect(config.current.trees.heightMin).toBe(defaults.trees.heightMin);
		expect(shown("trees", "heightMin")).toBe(defaults.trees.heightMin);
	});

	it("moves a control back to an earlier edit, not the default, when a later one is rejected", () => {
		const { config } = mountPanel();
		const earlier = defaults.trees.heightMin + 0.5;
		change("trees", "heightMin", earlier);

		change("trees", "heightMin", defaults.trees.heightMax + 5);

		expect(config.current.trees.heightMin).toBe(earlier);
		expect(shown("trees", "heightMin")).toBe(earlier);
	});

	it("moves the controls to the new values when the quality steps, without making them overrides", () => {
		const { config } = mountPanel();
		const before = shown("trees", "canopyClusters");

		act(() => config.setQuality(QualityLevel.Low));

		expect(shown("trees", "canopyClusters")).toBe(config.current.trees.canopyClusters);
		expect(shown("trees", "canopyClusters")).not.toBe(before);
		expect(config.getLayer(ConfigLayerId.Developer)).toEqual({ light: { expandRate: 3 } });
	});

	it("shows the new forest's values after a restart mounts another panel", () => {
		const { unmount } = mountPanel({ reducedMotion: false });
		unmount();

		const { config } = mountPanel({ reducedMotion: true });

		expect(config.current.travel.maxSpeed).not.toBe(defaults.travel.maxSpeed);
		expect(shown("travel", "maxSpeed")).toBe(config.current.travel.maxSpeed);
	});

	it("reports every rejected edit, not only the first", () => {
		const onIssues = vi.fn<(issues: ConfigIssue[]) => void>();
		mountPanel({ onIssues });

		for (const above of [1, 2, 3])
			change("trees", "heightMin", defaults.trees.heightMax + above);

		const reports = onIssues.mock.calls.filter(([issues]) => issues.some((issue) => issue.path === "trees.heightMin"));
		expect(reports).toHaveLength(3);
	});

	it("leaves the forest alone when a control reports the value already in effect", () => {
		const { config, onRestart } = mountPanel();
		const before = config.current;

		change("terrain", "amplitude", defaults.terrain.amplitude);
		change("light", "contractRate", defaults.light.contractRate);

		expect(onRestart).not.toHaveBeenCalled();
		expect(config.current).toBe(before);
		expect(config.getLayer(ConfigLayerId.Developer)).toEqual({ light: { expandRate: 3 } });
	});

	it("shows the quality level and follows a step made while it is open", () => {
		const { config } = mountPanel();

		act(() => config.setQuality(QualityLevel.Low));

		expect(screen.getByText("Quality: low")).toBeInTheDocument();
	});
});
