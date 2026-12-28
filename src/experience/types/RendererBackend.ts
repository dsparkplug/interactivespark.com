export enum RendererBackend {
	Pending = "pending",
	WebGpu = "webgpu",
	WebGl = "webgl",
	Fallback = "fallback",
}

// WebGPU is used wherever it is available, so the only preference is to force WebGL.
export enum RendererPreference {
	Auto = "auto",
	WebGl = "webgl",
}
