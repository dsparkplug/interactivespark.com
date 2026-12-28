// The build aliases bare "three" to this module so libraries share three/webgpu instead of pulling in the classic
// WebGL renderer. React Three Fiber only reaches WebGLRenderer when Canvas has no gl factory, which never happens here.
export * from "three/webgpu";

export class WebGLRenderer {
	constructor() {
		throw new Error("This site renders with WebGPURenderer; pass Canvas a gl factory instead.");
	}
}
