export interface Signal<T = void> {
	listen: (listener: (value: T) => void) => () => void;
	send: (value: T) => void;
}

// For an event that must be reported from the action itself, because a change of state can also come from elsewhere.
export function signal<T = void>(): Signal<T> {
	const listeners = new Set<(value: T) => void>();
	return {
		listen: (listener) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		send: (value) => {
			for (const listener of listeners)
				listener(value);
		},
	};
}
