import { type ReactNode, useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, Line, LineBasicNodeMaterial } from "three/webgpu";
import { useConfigSelector } from "../config/useConfigSelector";
import type { HeightField } from "../procedural/HeightField";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { traceBeam, traceGlow } from "../simulation/LightShape";

const pointCount = 64;
const aboveGround = 0.08;
const edgeColour = new Color("#7fd0ff");
const glowColour = new Color("#ffe08a");

interface Outline {
	line: Line;
	positions: BufferAttribute;
}

function createOutline(colour: Color): Outline {
	const positions = new BufferAttribute(new Float32Array((pointCount + 1) * 3), 3);
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", positions);
	const material = new LineBasicNodeMaterial({ color: colour, depthTest: false, transparent: true });
	const line = new Line(geometry, material);
	line.frustumCulled = false;
	line.renderOrder = 10;
	return { line, positions };
}

// Lifts a loop of points traced across the ground onto it.
function placeOutline(outline: Outline, flat: Float32Array, ground: HeightField): void {
	const array = outline.positions.array;
	for (let i = 0; i < pointCount; i++) {
		const x = flat[i * 2] ?? 0;
		const z = flat[i * 2 + 1] ?? 0;
		array[i * 3] = x;
		array[i * 3 + 1] = ground.heightAt(x, z) + aboveGround;
		array[i * 3 + 2] = z;
	}
	// The node renderer has no line loop, so the line returns to its first point.
	array[pointCount * 3] = array[0] ?? 0;
	array[pointCount * 3 + 1] = array[1] ?? 0;
	array[pointCount * 3 + 2] = array[2] ?? 0;
	outline.positions.needsUpdate = true;
}

// The torch's beam and glow drawn on the ground from the TypeScript shape, so a mismatch with the rendered light
// shows at once.
export default function LightOutline(): ReactNode {
	const { simulation, config } = useExperience();
	const shown = useConfigSelector(config, (current) => current.light.outline);
	const outlines = useMemo(() => ({
		beam: createOutline(edgeColour),
		glow: createOutline(glowColour),
		flat: new Float32Array(pointCount * 2),
	}), []);

	useEffect(() => () => {
		for (const outline of [outlines.beam, outlines.glow]) {
			outline.line.geometry.dispose();
			const material = outline.line.material;
			if (!Array.isArray(material))
				material.dispose();
		}
	}, [outlines]);

	useSafeFrame(() => {
		if (!shown)
			return;

		const shape = simulation.light.shape;
		traceBeam(shape, pointCount, outlines.flat);
		placeOutline(outlines.beam, outlines.flat, simulation.ground);
		traceGlow(shape, pointCount, outlines.flat);
		placeOutline(outlines.glow, outlines.flat, simulation.ground);
	});

	if (!shown)
		return null;

	return (
		<>
			<primitive object={outlines.beam.line} />
			<primitive object={outlines.glow.line} />
		</>
	);
}
