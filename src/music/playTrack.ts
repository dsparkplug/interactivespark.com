import { musicEngine } from "./musicPlayer";
import { useMusicStore } from "./musicStore";

// Called from inside a click, tap or key press, because browsers only let audio start in response to one.
export function playOfferedTune(): boolean {
	if (useMusicStore.getState().offeredTrackId === null)
		return false;

	musicEngine.prepare();
	return useMusicStore.getState().playOffered();
}
