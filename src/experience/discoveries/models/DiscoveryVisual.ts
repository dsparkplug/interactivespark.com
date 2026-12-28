import type { Group } from "three/webgpu";
import type { AssetLibrary } from "../../assets/AssetLibrary";
import type { DiscoverySettings } from "../../config/schema";
import type { HeightField } from "../../procedural/HeightField";
import type { Vec3 } from "../../shared/vec3";
import type { BodyShape, Mirroring, ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import type { ShelterScene } from "../../types/ShelterScene";
import type { WebSite } from "../../types/WebSite";

// What a model needs each frame. "How a discovery looks before it is found" in docs/guides/DISCOVERIES.md describes
// each value.
export interface VisualFrame {
	time: number;
	// Time scaled by motion each frame, so anything that cycles slows under reduced motion without jumping.
	motionTime: number;
	// From 0 to 1, where 1 is eyes glinting in full with the body unlit.
	eyeshine: number;
	// False while the body is dark and nobody is looking, so idle motion can be skipped.
	animate: boolean;
	// From 0 (still) to 1, scaling the pace of idle movement and the size of flicker.
	motion: number;
	camera: Vec3;
	spark: Vec3;
	// From 0 to 1, how strongly the spark's nearness calls for a threat display.
	roused: number;
	// Where the scene inside a bus shelter has got to, for a discovery that plays one.
	scene: Readonly<ShelterScene> | null;
	settings: Readonly<DiscoverySettings>;
}

// What every discovery model provides, whether loaded from GLBs or built in code. Models are built facing +X
// with their profile in the XY plane and their base at the origin.
export interface DiscoveryVisual {
	readonly group: Group;
	readonly orientation: ModelOrientation;
	// Left out, the model is never mirrored.
	readonly mirroring?: Mirroring;
	// The body the light rules measure, in metres at scale 1 from the spot it stands on, for a model that knows it.
	readonly body?: Readonly<BodyShape>;
	// Called before settle each time a model is placed on a web anchor, with its scale, to hang its web there.
	hang?(site: Readonly<WebSite>, scale: number, settings: Readonly<DiscoverySettings["web"]>): void;
	// Called each time the model is placed and posed, so a part standing away from the origin can rest on the ground
	// beneath it, and a model that reacts to the spark can start again from rest.
	settle(ground: HeightField): void;
	update(frame: Readonly<VisualFrame>): void;
	dispose(): void;
}

export interface ModelContext {
	light: DiscoveryLight;
	assets: AssetLibrary;
}
