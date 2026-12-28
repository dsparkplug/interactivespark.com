import { parseExperienceParams } from "../experience/config/urlParams";
import type { ExperienceParams } from "../experience/types/ExperienceParams";
import { noPlants } from "./configs";

// The parameters of a forest without its native plants, for a test that builds a whole runtime and looks at something
// else (see noPlants in configs.ts). The overrides stand in for ?config.
export function bareForestParams(search: string, overrides: object = {}): ExperienceParams {
	const params = parseExperienceParams(search);
	if (params.config !== undefined)
		throw new Error("Pass the configuration as overrides, because ?config would be ignored.");

	return { ...params, config: { ...noPlants, ...overrides } };
}
