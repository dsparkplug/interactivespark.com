import { comfortLayer, useComfortStore } from "@/comfort/comfortStore";
import { playOfferedTune } from "@/music/playTrack";
import { SetupWarning } from "@/types/SetupWarning";
import { AssetLibrary } from "../assets/AssetLibrary";
import { LoadingWork } from "../assets/LoadingWork";
import { ConfigStore } from "../config/ConfigStore";
import { detectQuality } from "../config/detectQuality";
import defaults from "../config/experience.json";
import { QualityGovernor } from "../config/QualityGovernor";
import type { ConfigIssue } from "../config/resolveConfig";
import { type DownloadSettings, particleLimit } from "../config/schema";
import { createInputs } from "../input/attachInputs";
import { SparkField } from "../materials/SparkField";
import { GpuParticleSystem } from "../particles/GpuParticleSystem";
import { randomSeed } from "../procedural/seededRandom";
import { Simulation } from "../simulation/Simulation";
import { totalFound, useDiscoveryTallyStore } from "../state/discoveryTallyStore";
import { shelterTypes } from "../types/Discovery";
import type { ExperienceParams } from "../types/ExperienceParams";
import type { PastFinds } from "../types/PastFinds";
import type { QualityLevel } from "../types/QualityLevel";
import type { ExperienceRuntime } from "./ExperienceContext";

const testMaxFrameDelta = 0.5;

// React calls the forest's runtime initialiser twice in development, with the same params, and keeps one result. The
// second store starts from the issues the first reported, so each ?config issue is warned about once per mount.
const reportedOnMount = new WeakMap<ExperienceParams, ReadonlySet<string>>();

// Shown in production too, because a shared ?config link with a mistake otherwise loses its values without a word.
function reportIssues(issues: ConfigIssue[]): void {
	console.warn(`${SetupWarning.ConfigurationIssues} (the affected values fall back to the layer underneath):`, issues);
}

// What a restart carries over from the forest it replaces, so the new one differs only by the changed settings and
// warns only about new configuration issues. The particles stay because nothing a restart disposes would free their
// storage buffers (see GpuParticleSystem). The asset library stays too and keeps its models. It keeps its textures as
// well, unless a developer override changes the texture size, in which case it loads them again at the new size. The
// quality governor stays so that it remembers which levels have failed.
export interface CarriedOver {
	seed: number;
	quality: QualityLevel;
	developer: unknown;
	reported: ReadonlySet<string>;
	sparkField: SparkField;
	particles: GpuParticleSystem;
	assets: AssetLibrary;
	qualityGovernor: QualityGovernor;
}

function pastFinds(): PastFinds {
	const { counts, shelterFoundAt } = useDiscoveryTallyStore.getState();
	const shelters = [...shelterTypes].filter((type) => (counts[type] ?? 0) > 0);
	return { found: totalFound(counts), shelters, shelterFoundAt };
}

export function carryOver(runtime: ExperienceRuntime, developer: unknown): CarriedOver {
	const { simulation, config, sparkField, particles, assets, qualityGovernor } = runtime;
	return {
		seed: simulation.seed,
		quality: config.qualityLevel,
		developer,
		reported: config.reported,
		sparkField,
		particles,
		assets,
		qualityGovernor,
	};
}

// Creates no GPU resources and starts no downloads, because React may call it twice and discard one result.
export function createRuntime(params: ExperienceParams, reducedMotion: boolean, carried?: CarriedOver): ExperienceRuntime {
	const config = new ConfigStore({
		defaults,
		quality: carried?.quality ?? params.quality ?? detectQuality(),
		reducedMotion,
		comfort: comfortLayer(useComfortStore.getState()),
		developer: carried ? carried.developer : params.config,
		onIssues: reportIssues,
		reported: carried?.reported ?? reportedOnMount.get(params),
		textureSize: carried?.assets.textureSize,
	});
	if (!carried)
		reportedOnMount.set(params, config.reported);
	// ?seed is kept apart from ?config, so a ?config the resolver has to discard never changes which forest is shown.
	const seed = carried?.seed ?? params.seed ?? config.current.world.seed ?? randomSeed();
	const simulation = new Simulation(seed, () => config.current, {
		maxFrameDelta: params.test ? testMaxFrameDelta : undefined,
		fixedPlacement: params.place,
		// Finds kept from earlier visits, so the bus shelters stay as rare across visits as within one.
		pastFinds: pastFinds(),
	});
	// A press in front of a gramophone plays its tune instead of sending a pulse.
	const press = (): void => {
		if (!playOfferedTune())
			simulation.triggerPulse();
	};
	const inputs = createInputs({ simulation, getConfig: () => config.current, press });
	const adaptiveQuality = params.quality === null && !params.test && config.current.quality.adaptive;
	// The store resolves the carried library's texture size unless a developer override changes it, so the restart after
	// a quality step loads no textures. Another size keeps the models and loads its own textures.
	const downloads = (): DownloadSettings => config.current.downloads;
	const assets = carried?.assets ?? new AssetLibrary(config.current.quality.textureSize, downloads);
	assets.useSettings(config.current.quality.textureSize, downloads);
	const sparkField = carried?.sparkField ?? new SparkField();
	// Sized at the limit, so no count or quality step ever rebuilds the system and strands its storage buffers.
	const particles = carried?.particles ?? new GpuParticleSystem(particleLimit, sparkField);
	return {
		config,
		simulation,
		sparkField,
		particles,
		inputs,
		adaptiveQuality,
		assets,
		loadingWork: new LoadingWork(),
		qualityGovernor: carried?.qualityGovernor ?? new QualityGovernor(),
	};
}
