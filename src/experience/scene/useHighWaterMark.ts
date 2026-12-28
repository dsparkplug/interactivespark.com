import { useState } from "react";

// The largest value seen so far. Buffers sized from it grow when a setting rises but are kept when it falls, so
// stepping quality down never reallocates them.
export function useHighWaterMark(value: number): number {
	const [peak, setPeak] = useState(value);
	if (value > peak)
		setPeak(value);
	return Math.max(peak, value);
}
