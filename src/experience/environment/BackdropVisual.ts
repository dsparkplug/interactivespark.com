import { Group, Mesh, SphereGeometry, Sprite } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { GlowSpriteMaterial } from "../materials/GlowSpriteMaterial";
import { RidgeMaterial } from "../materials/RidgeMaterial";
import { SkyMaterial } from "../materials/SkyMaterial";
import type { SparkField } from "../materials/SparkField";
import { StarMaterial } from "../materials/StarMaterial";
import { subSeed } from "../procedural/seededRandom";
import { setColour } from "../shared/colour";
import { type Vec3, vec3 } from "../shared/vec3";
import { createRidgeGeometry, createStarField, moonDirection } from "./backdropGeometry";

const skyRadius = 190;
const starRadius = 175;
const moonRadius = 165;
const firstRidgeRadius = 115;
const ridgeSpacing = 18;
const moonDiscFalloff = 0.08;
const moonHaloFalloff = 3;
const moonHaloScale = 3;
const moonHaloBrightness = 0.05;
// Each ridge further out stands taller, as a fraction of the configured ridge height.
const nearestRidgeHeight = 0.55;
const ridgeHeightStep = 0.25;

type RidgeMesh = Mesh<ReturnType<typeof createRidgeGeometry>, RidgeMaterial>;

export interface BackdropOptions {
	seed: number;
	starCapacity: number;
	ridgeLayers: number;
	ridgeHeight: number;
	escarpmentHeight: number;
}

// Everything far away: sky, stars, moon and the layered skyline. It moves with the camera but never turns with it,
// so it reads as infinitely distant while the trail winds beneath it.
export class BackdropVisual {
	readonly group = new Group();
	private readonly _sky: Mesh<SphereGeometry, SkyMaterial>;
	private readonly _stars: Sprite;
	private readonly _starMaterial: StarMaterial;
	private readonly _starCapacity: number;
	private readonly _moon = new Group();
	private readonly _moonDisc = new GlowSpriteMaterial(moonDiscFalloff);
	private readonly _moonHalo = new GlowSpriteMaterial(moonHaloFalloff);
	private readonly _moonDiscSprite = new Sprite(this._moonDisc);
	private readonly _moonHaloSprite = new Sprite(this._moonHalo);
	private readonly _ridges: RidgeMesh[];
	private readonly _direction: Vec3 = vec3();

	constructor(options: BackdropOptions, field: SparkField) {
		this._sky = new Mesh(new SphereGeometry(skyRadius, 32, 16), new SkyMaterial());
		this._sky.renderOrder = -10;
		this._sky.frustumCulled = false;

		this._starCapacity = options.starCapacity;
		this._starMaterial = new StarMaterial(createStarField(subSeed(options.seed, "stars"), Math.max(1, options.starCapacity), starRadius), field);
		this._stars = new Sprite(this._starMaterial);
		// three frees a buffer read through a node only with the geometry it was drawn with, so the stars get their
		// own copy of the sprite quad rather than the one every sprite shares, and dispose frees their buffer.
		this._stars.geometry = this._stars.geometry.clone();
		this._stars.count = options.starCapacity;
		this._stars.frustumCulled = false;
		this._stars.renderOrder = -9;

		this._moonHaloSprite.renderOrder = -8;
		this._moonDiscSprite.renderOrder = -7;
		this._moon.add(this._moonHaloSprite, this._moonDiscSprite);

		this._ridges = Array.from({ length: options.ridgeLayers }, (_, layer) => {
			const geometry = createRidgeGeometry({
				seed: subSeed(options.seed, `ridge ${layer}`),
				radius: firstRidgeRadius + layer * ridgeSpacing,
				height: options.ridgeHeight * (nearestRidgeHeight + layer * ridgeHeightStep),
				escarpment: layer === options.ridgeLayers - 1 ? options.escarpmentHeight : 0,
			});
			const mesh = new Mesh(geometry, new RidgeMaterial(options.ridgeLayers > 1 ? layer / (options.ridgeLayers - 1) : 0));
			mesh.renderOrder = -6 - layer;
			mesh.frustumCulled = false;
			return mesh;
		});

		this.group.add(this._sky, this._stars, this._moon, ...this._ridges);
	}

	update(camera: Vec3, config: ExperienceConfig): void {
		const backdrop = config.backdrop;
		const palette = config.palette;
		const direction = moonDirection(backdrop.moonAzimuth, backdrop.moonElevation, this._direction);

		this._sky.position.set(camera.x, camera.y, camera.z);
		this._sky.material.sync(config, direction);

		this._stars.position.set(camera.x, camera.y, camera.z);
		this._stars.count = Math.min(config.backdrop.starCount, this._starCapacity);
		this._starMaterial.sync(config);

		this._moon.visible = backdrop.moonEnabled;
		this._moon.position.set(
			camera.x + direction.x * moonRadius,
			camera.y + direction.y * moonRadius,
			camera.z + direction.z * moonRadius,
		);
		this._moonDiscSprite.scale.setScalar(backdrop.moonSize);
		this._moonHaloSprite.scale.setScalar(backdrop.moonSize * moonHaloScale);
		setColour(this._moonDisc.glowColour.value, palette.moon);
		this._moonDisc.glowIntensity.value = backdrop.moonBrightness;
		setColour(this._moonHalo.glowColour.value, palette.moon);
		this._moonHalo.glowIntensity.value = backdrop.moonBrightness * moonHaloBrightness;

		for (const ridge of this._ridges) {
			ridge.position.set(camera.x, camera.y, camera.z);
			ridge.material.sync(config);
		}
	}

	dispose(): void {
		this._sky.geometry.dispose();
		this._sky.material.dispose();
		this._stars.geometry.dispose();
		this._starMaterial.dispose();
		this._moonDisc.dispose();
		this._moonHalo.dispose();
		for (const ridge of this._ridges) {
			ridge.geometry.dispose();
			ridge.material.dispose();
		}
	}
}
