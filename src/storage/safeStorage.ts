import type { StateStorage } from "zustand/middleware";

// Storage access throws in some private windows, when site data is blocked and outside a browser, so settings simply stop persisting.
export const safeStorage: StateStorage = {
	getItem: (name) => {
		try {
			return window.localStorage.getItem(name);
		} catch {
			return null;
		}
	},
	setItem: (name, value) => {
		try {
			window.localStorage.setItem(name, value);
		} catch { /* not persisted */ }
	},
	removeItem: (name) => {
		try {
			window.localStorage.removeItem(name);
		} catch { /* not persisted */ }
	},
};
