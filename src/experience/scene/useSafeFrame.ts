import { type RenderCallback, useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";

// React Three Fiber runs frame callbacks outside React with no try around them, so a throw would freeze the canvas
// without reaching an error boundary. Throwing it again from a state update hands it to React instead, so the route's
// error page shows it and reports it.
export function useSafeFrame(callback: RenderCallback, priority?: number): void {
	const [, setFailure] = useState<undefined>();
	const failed = useRef(false);

	useFrame((state, delta, frame) => {
		if (failed.current)
			return;

		try {
			callback(state, delta, frame);
		} catch (error) {
			failed.current = true;
			setFailure(() => {
				throw error;
			});
		}
	}, priority);
}
