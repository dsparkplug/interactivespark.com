import { type PointerEvent, useEffect, useRef, useState } from "react";
import { inMilliseconds, musicSettings } from "@/music/musicSettings";

interface TouchTooltipHandlers {
	onPointerDown: (event: PointerEvent<HTMLElement>) => void;
	onPointerUp: () => void;
	onPointerCancel: () => void;
}

export interface TouchTooltip {
	touch: boolean;
	shown: boolean;
	handlers: TouchTooltipHandlers;
}

// A touch screen has no hover, so a button's tooltip shows as soon as a finger lands and stays a little after it lifts,
// long enough to read what the tap did. Sliding the finger off the button before lifting it cancels the tap.
export function useTouchTooltip(): TouchTooltip {
	const [touch, setTouch] = useState(false);
	const [shown, setShown] = useState(false);
	const hideTimer = useRef(0);

	useEffect(() => () => window.clearTimeout(hideTimer.current), []);

	function onPointerDown(event: PointerEvent<HTMLElement>): void {
		const touched = event.pointerType !== "mouse";
		setTouch(touched);
		if (!touched)
			return;

		window.clearTimeout(hideTimer.current);
		setShown(true);
	}

	function onPointerEnd(): void {
		if (!shown)
			return;

		window.clearTimeout(hideTimer.current);
		hideTimer.current = window.setTimeout(() => setShown(false), inMilliseconds(musicSettings.touchTooltipLinger));
	}

	return { touch, shown, handlers: { onPointerDown, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd } };
}
