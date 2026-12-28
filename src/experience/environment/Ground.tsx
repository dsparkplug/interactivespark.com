import { type ReactNode, useEffect, useMemo } from "react";
import { useConfigSelector } from "../config/useConfigSelector";
import { GroundMaterial } from "../materials/GroundMaterial";
import { TreadPattern } from "../materials/TreadPattern";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { TextureSet } from "../types/Assets";
import { GroundGrid } from "./GroundGrid";
import { TrailSurfaceMesh } from "./TrailSurfaceMesh";

export function Ground(): ReactNode {
	const { simulation, config, sparkField, assets } = useExperience();
	const size = useConfigSelector(config, (current) => current.terrain.gridSize);
	const rowSpacing = useConfigSelector(config, (current) => current.terrain.trailRowSpacing);
	const columns = useConfigSelector(config, (current) => current.terrain.trailColumns);
	const material = useMemo(() => new GroundMaterial(sparkField), [sparkField]);
	const treadMaterial = useMemo(() => new GroundMaterial(sparkField, new TreadPattern()), [sparkField]);
	const grid = useMemo(() => new GroundGrid(simulation.ground, material, size), [simulation, material, size]);
	const trail = useMemo(
		() => new TrailSurfaceMesh(simulation.ground, treadMaterial, rowSpacing, columns),
		[simulation, treadMaterial, rowSpacing, columns],
	);

	useEffect(() => () => material.dispose(), [material]);
	useEffect(() => () => treadMaterial.dispose(), [treadMaterial]);

	useEffect(() => {
		if (!config.current.textures.enabled)
			return;

		let cancelled = false;
		// The library warns about a set that fails, and the procedural ground stays.
		Promise.all([assets.textureSet(TextureSet.LeafLitter), assets.textureSet(TextureSet.TrailDirt)]).then(([litter, dirt]) => {
			if (cancelled)
				return;

			material.applyTextures(litter, dirt);
			treadMaterial.applyTextures(litter, dirt);
		}, () => undefined);
		return () => {
			cancelled = true;
		};
	}, [assets, config, material, treadMaterial]);
	useEffect(() => () => grid.dispose(), [grid]);
	useEffect(() => () => trail.dispose(), [trail]);

	useSafeFrame(() => {
		const current = config.current;
		material.sync(current);
		treadMaterial.sync(current);
		trail.follow(simulation.travel.furthest);
		grid.follow(
			simulation.rig.position.x,
			simulation.rig.position.z,
			simulation.travel.distance,
			current.terrain,
			trail.covered,
		);
	});

	return (
		<>
			<primitive object={grid.mesh} />
			<primitive object={trail.mesh} />
		</>
	);
}
