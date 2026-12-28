import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from "three/webgpu";
import { silkDirectionAttribute, SilkMaterial, silkThreadAttribute } from "../../materials/SilkMaterial";
import { type WebThread, webThreadLimit } from "../../procedural/orbWeb";
import { subtractVec3, vec3 } from "../../shared/vec3";
import type { DiscoveryLight } from "../../types/DiscoveryLight";

const cornersPerThread = 4;
const indicesPerThread = 6;
const edges = [-1, 1] as const;

function dynamicAttribute(itemSize: number): BufferAttribute {
	const array = new Float32Array(webThreadLimit * cornersPerThread * itemSize);
	return new BufferAttribute(array, itemSize).setUsage(DynamicDrawUsage);
}

function ribbonIndices(): Uint16Array {
	const indices = new Uint16Array(webThreadLimit * indicesPerThread);
	for (let thread = 0; thread < webThreadLimit; thread++) {
		const first = thread * cornersPerThread;
		indices.set([first, first + 1, first + 2, first + 2, first + 1, first + 3], thread * indicesPerThread);
	}
	return indices;
}

// A web's threads as ribbons, in buffers sized for the largest web and filled each time one is hung.
export class OrbWebMesh {
	readonly mesh: Mesh;
	readonly material: SilkMaterial;
	private readonly _geometry = new BufferGeometry();
	private readonly _position = dynamicAttribute(3);
	private readonly _direction = dynamicAttribute(3);
	private readonly _thread = dynamicAttribute(4);

	constructor(light: DiscoveryLight) {
		this.material = new SilkMaterial(light);
		this._geometry.setAttribute("position", this._position);
		this._geometry.setAttribute(silkDirectionAttribute, this._direction);
		this._geometry.setAttribute(silkThreadAttribute, this._thread);
		this._geometry.setIndex(new BufferAttribute(ribbonIndices(), 1));
		this._geometry.setDrawRange(0, 0);
		this.mesh = new Mesh(this._geometry, this.material);
		// Its bounds would change with every web, and the only one shown is near the visitor.
		this.mesh.frustumCulled = false;
		// WebGPU warns about an indexed draw of no indices, so the mesh stays hidden until a web is hung.
		this.mesh.visible = false;
	}

	hang(threads: readonly WebThread[]): void {
		const direction = vec3();
		threads.forEach(({ start, end, strength }, index) => {
			subtractVec3(direction, end, start);
			[start, end].forEach((node, at) => {
				edges.forEach((edge, side) => {
					const corner = index * cornersPerThread + at * edges.length + side;
					this._position.setXYZ(corner, node.x, node.y, node.z);
					this._direction.setXYZ(corner, direction.x, direction.y, direction.z);
					this._thread.setXYZW(corner, edge, node.give, node.sway, strength);
				});
			});
		});
		this._position.needsUpdate = true;
		this._direction.needsUpdate = true;
		this._thread.needsUpdate = true;
		this._geometry.setDrawRange(0, threads.length * indicesPerThread);
		this.mesh.visible = threads.length > 0;
	}

	dispose(): void {
		this._geometry.dispose();
		this.material.dispose();
	}
}
