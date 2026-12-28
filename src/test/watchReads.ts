import type { ExperienceConfig } from "../experience/config/schema";

// Wraps a configuration so that every setting read through it, at any depth, is reported by its path.
export function watchReads(config: ExperienceConfig, onRead: (path: string) => void): ExperienceConfig {
	const proxies = new WeakMap<object, object>();
	const watch = (value: object, path: string): object => {
		const known = proxies.get(value);
		if (known)
			return known;

		const proxy = new Proxy(value, {
			get(target, key, receiver) {
				const child: unknown = Reflect.get(target, key, receiver);
				if (typeof key !== "string")
					return child;

				const childPath = path === "" ? key : `${path}.${key}`;
				onRead(childPath);
				return typeof child === "object" && child !== null ? watch(child, childPath) : child;
			},
		});
		proxies.set(value, proxy);
		return proxy;
	};
	return watch(config, "") as ExperienceConfig;
}
