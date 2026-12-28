// Waits for the next task, so every promise already settled has run its callbacks. Work that waits on a timer or a
// later task of its own may still be pending, so a negative assertion after it covers only promises. It never
// resolves under fake timers.
export async function flushPromises(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}
