import { type RefObject, useEffect } from "react";
import { TrackSource } from "@/types/Music";
import { trackById } from "./catalogue";
import { musicEngine } from "./musicPlayer";
import { useMusicStore } from "./musicStore";

export function useMusicEngine(audioRef: RefObject<HTMLAudioElement | null>): void {
	useEffect(() => {
		musicEngine.attach(audioRef.current);
		// Only playback, the track and the volume matter here; reacting to the rest of the store would restart fades.
		const unsubscribe = useMusicStore.subscribe((state, previous) => {
			if (state.playing === previous.playing
				&& state.selectedTrackId === previous.selectedTrackId
				&& state.volume === previous.volume)
				return;

			const track = trackById(state.selectedTrackId);
			if (state.playing && track?.source === TrackSource.File)
				musicEngine.play(track.src, state.volume);
			else
				musicEngine.pause();
		});

		return () => {
			unsubscribe();
			musicEngine.dispose();
			musicEngine.attach(null);
		};
	}, [audioRef]);
}
