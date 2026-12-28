export type PlainObject = Record<string, unknown>;

export function isPlainObject(value: unknown): value is PlainObject {
	if (value === null || typeof value !== "object" || Array.isArray(value))
		return false;

	const prototype: unknown = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

// Merged and cloned objects have no prototype, so a key such as "__proto__" from parsed JSON stays an ordinary key that
// validation reports, rather than replacing the object's prototype.
function emptyObject(): PlainObject {
	return Object.create(null) as PlainObject;
}

// Plain objects merge key by key; arrays and primitives in the override replace the base value.
export function deepMerge(base: unknown, override: unknown): unknown {
	if (override === undefined)
		return cloneDeep(base);
	if (!isPlainObject(base) || !isPlainObject(override))
		return cloneDeep(override);

	const result = emptyObject();
	for (const key of Object.keys(base))
		result[key] = cloneDeep(base[key]);
	for (const key of Object.keys(override))
		result[key] = deepMerge(base[key], override[key]);
	return result;
}

export function cloneDeep(value: unknown): unknown {
	if (Array.isArray(value))
		return value.map(cloneDeep);
	if (!isPlainObject(value))
		return value;

	const result = emptyObject();
	for (const key of Object.keys(value))
		result[key] = cloneDeep(value[key]);
	return result;
}

export function getAtPath(value: unknown, path: readonly PropertyKey[]): unknown {
	let current = value;
	for (const key of path) {
		if (!isPlainObject(current))
			return undefined;

		current = current[String(key)];
	}
	return current;
}

export function setAtPath(target: unknown, path: readonly PropertyKey[], value: unknown): void {
	const parentPath = path.slice(0, -1);
	const key = path[path.length - 1];
	const parent = getAtPath(target, parentPath);
	if (key === undefined || !isPlainObject(parent))
		return;

	if (value === undefined)
		delete parent[String(key)];
	else
		parent[String(key)] = value;
}

export function setAtPathCreating(target: PlainObject, path: readonly string[], value: unknown): void {
	let current = target;
	for (const key of path.slice(0, -1)) {
		const next = current[key];
		if (isPlainObject(next)) {
			current = next;
		} else {
			const created = emptyObject();
			current[key] = created;
			current = created;
		}
	}

	const last = path[path.length - 1];
	if (last !== undefined)
		current[last] = value;
}
