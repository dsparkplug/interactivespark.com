import { TrackSource } from "@/types/Music";
import { trackById } from "./catalogue";
import { MusicEngine } from "./MusicEngine";
import { musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";

// One player for the whole site, so a click in the forest can start it as well as the music icon. When a tune ends
// another found tune follows at random, or the same one again if it is the only one found. A system play control
// still shows the last mp3, so it turns the music back on only while an mp3 is selected.
export const musicEngine = new MusicEngine(musicSettings, {
	refused: () => useMusicStore.getState().setPlaying(false),
	resumed: () => {
		const { selectedTrackId, setPlaying } = useMusicStore.getState();
		if (trackById(selectedTrackId)?.source === TrackSource.File)
			setPlaying(true);
		else
			musicEngine.pause();
	},
	ended: () => {
		if (!useMusicStore.getState().moveToAnotherFound())
			musicEngine.replay();
	},
});
