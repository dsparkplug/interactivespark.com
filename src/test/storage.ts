type SimpleStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function memoryStorage(): SimpleStorage {
	const items = new Map<string, string>();
	return {
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key),
	};
}

export function throwingStorage(): SimpleStorage {
	const fail = (): never => {
		throw new Error("Storage is blocked");
	};
	return { getItem: fail, setItem: fail, removeItem: fail };
}
