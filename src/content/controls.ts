import { InputMethod } from "@/types/InputMethod";
import { MotionPreference } from "@/types/MotionPreference";

interface Control {
	action: string;
	how: string;
}

export const inputMethods = [InputMethod.Mouse, InputMethod.Touch, InputMethod.Keyboard];

export const inputMethodLabels: Record<InputMethod, string> = {
	[InputMethod.Mouse]: "Mouse",
	[InputMethod.Touch]: "Touch",
	[InputMethod.Keyboard]: "Keyboard",
};

export const controlsIntro = "Travel along the trail, then stop. While you are still, the light spreads and reveals wildlife "
	+ "and other finds in the dark. Glinting eyes ahead mean something is waiting, so stop and let the light reach it.";

export const controlsNote = "When a gramophone offers a new tune, click, tap or press Enter to play it.";

export const startlingNote = "One rare scene shakes the view and puts your light out for a few seconds. You can switch it "
	+ "off under Comfort.";

interface ComfortSetting {
	label: string;
	hint: string;
}

export const comfortIntro = "Changes apply at once and are saved in this browser.";

export const comfortReset = { label: "Reset to defaults", done: "Comfort settings are back to their defaults." };

export const motionSetting = {
	label: "Motion",
	hint: "Reduced motion slows the sway, drift and flicker of the forest and keeps the view level.",
};

export const motionLabels: Record<MotionPreference, string> = {
	[MotionPreference.System]: "Follow my system",
	[MotionPreference.Reduced]: "Reduced",
	[MotionPreference.Full]: "Full",
};

export const startlingScenesSetting: ComfortSetting = {
	label: "Startling scenes",
	hint: "Switch off to leave out the rare scene that shakes the view and puts your light out.",
};

export const cardsStaySetting: ComfortSetting = {
	label: "Keep cards until closed",
	hint: "Cards about what you find stay on screen until you close them, rather than fading after a few seconds.",
};

export const easyMovementSetting: ComfortSetting = {
	label: "Easy movement",
	hint: "Ride along the trail with single presses. The up arrow or the Ride button starts the ride, and the down arrow, "
		+ "Space or the Stop button stops it. If the ride pauses at something you have found, press the up arrow or Ride to go on.",
};

export const stopForEyesSetting: ComfortSetting = {
	label: "Stop when eyes appear",
	hint: "The ride stops by itself once glinting eyes ahead are close enough for your light to reach.",
};

export const controls: Record<InputMethod, Control[]> = {
	[InputMethod.Mouse]: [
		{ action: "Travel", how: "Point at the trail ahead and the spark follows it." },
		{ action: "Stop", how: "Rest the cursor, or move it off the trail." },
		{ action: "Brake", how: "Hold the left button." },
		{ action: "Move forward", how: "Hold the left button and drag up. This works with the cursor off the trail too." },
		{ action: "Back up", how: "Hold the left button and drag down." },
		{ action: "Pulse of light", how: "Click." },
	],
	[InputMethod.Touch]: [
		{ action: "Travel", how: "Drag one finger anywhere. The spark follows your finger's movement, so your finger never hides it." },
		{ action: "Stop", how: "Lift your finger, or hold it still." },
		{ action: "Brake", how: "Hold two fingers on the screen." },
		{ action: "Move forward", how: "Drag two fingers up. This works with the spark off the trail too." },
		{ action: "Back up", how: "Drag two fingers down." },
		{ action: "Pulse of light", how: "Tap." },
	],
	[InputMethod.Keyboard]: [
		{ action: "Travel", how: "Hold the arrow keys to steer the spark along the trail." },
		{ action: "Stop", how: "Let go of the arrow keys." },
		{ action: "Brake", how: "Hold Space." },
		{ action: "Move forward", how: "Hold Space and the up arrow." },
		{ action: "Back up", how: "Hold Space and the down arrow." },
		{ action: "Pulse of light", how: "Tap Space, or press Enter." },
	],
};

const keyboardSteps = controls[InputMethod.Keyboard].map(({ action, how }) => `${action}: ${how}`);

// The forest's description for screen readers, read each time it gains focus. A screen-reader user plays with the
// keyboard, so it gives only the keyboard controls and leaves the rest to the guide.
export const controlsDescription = [
	controlsIntro,
	"Keyboard controls.",
	...keyboardSteps,
	controlsNote,
	startlingNote,
	"The Controls button after the forest lists the mouse and touch controls too. The Comfort button after it holds "
		+ "settings for motion, startling scenes and cards, and easy movement, which rides along the trail with single key "
		+ "presses.",
].join(" ");
