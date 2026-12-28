import { useThree } from "@react-three/fiber";
import { WebGPURenderer } from "three/webgpu";

// React Three Fiber types its renderer as WebGLRenderer; at runtime it is always the node renderer created in
// createRenderer, which this narrows to.
export function useNodeRenderer(): WebGPURenderer {
	const gl: unknown = useThree((state) => state.gl);
	if (!(gl instanceof WebGPURenderer))
		throw new Error("The interactive forest requires the WebGPURenderer.");

	return gl;
}
