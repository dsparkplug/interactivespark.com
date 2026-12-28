import { useEffect, useState } from "react";

// A section becomes active once its heading rises within this many pixels of the top of the window.
const activationLine = 96;

function findActiveSection(ids: readonly string[]): string | undefined {
	const root = document.documentElement;
	if (window.innerHeight + window.scrollY >= root.scrollHeight - 1)
		return ids.at(-1);

	let active = ids[0];
	for (const id of ids) {
		const element = document.getElementById(id);
		if (element && element.getBoundingClientRect().top <= activationLine)
			active = id;
	}
	return active;
}

interface ActiveSection {
	active: string | undefined;
	pin: (id: string) => void;
}

// Input that means the visitor has taken over scrolling, so a pinned section gives way.
const manualScrollEvents = ["wheel", "touchstart", "keydown", "mousedown"] as const;

export function useActiveSection(ids: readonly string[]): ActiveSection {
	const [active, setActive] = useState<string>();
	const [pinned, setPinned] = useState<string>();

	useEffect(() => {
		let frame = 0;

		function update(): void {
			frame = 0;
			setActive(findActiveSection(ids));
		}

		function schedule(): void {
			if (frame === 0)
				frame = requestAnimationFrame(update);
		}

		update();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
		};
	}, [ids]);

	// A short last section may never reach the top, so a section chosen from the contents stays active until the visitor scrolls.
	useEffect(() => {
		if (pinned === undefined)
			return;

		function release(): void {
			setPinned(undefined);
		}

		for (const type of manualScrollEvents)
			window.addEventListener(type, release, { passive: true });
		return () => {
			for (const type of manualScrollEvents)
				window.removeEventListener(type, release);
		};
	}, [pinned]);

	return { active: pinned ?? active, pin: setPinned };
}
