import { useEffect, useState } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { onSpotifyMakeWay, onSpotifyPlaying } from "./spotifyPlayback";

// Covers a phone held either way, as a landscape phone is wide but has the least height to spare.
const smallScreen = "(max-width: 480px), (max-height: 480px)";

enum CollapseStage {
	AwaitingStart = "awaiting-start",
	Counting = "counting",
	Collapsed = "collapsed",
	KeptOpen = "kept-open",
}

export interface PlayerCollapse {
	available: boolean;
	collapsed: boolean;
	toggle: () => void;
}

function focusInPlayerOption(): boolean {
	return Boolean(document.activeElement?.closest("[data-player-option]"));
}

// The count starts from Spotify's own report of playing, because until then Bandcamp may be the only player that works.
// A keyboard visitor may be playing Bandcamp unseen once Spotify has made way, so it then stays on screen.
export function usePlayerCollapse(sharedTrackId: string | null): PlayerCollapse {
	const small = useMediaQuery(smallScreen);
	const trackId = small ? sharedTrackId : null;
	const [stage, setStage] = useState(CollapseStage.AwaitingStart);
	const [stageTrackId, setStageTrackId] = useState(trackId);
	if (stageTrackId !== trackId) {
		setStageTrackId(trackId);
		setStage(CollapseStage.AwaitingStart);
	}

	useEffect(() => {
		if (trackId === null || stage !== CollapseStage.AwaitingStart)
			return;

		return onSpotifyPlaying(() => setStage(CollapseStage.Counting));
	}, [trackId, stage]);

	useEffect(() => {
		if (trackId === null)
			return;

		return onSpotifyMakeWay(() => setStage(CollapseStage.KeptOpen));
	}, [trackId]);

	useEffect(() => {
		if (stage !== CollapseStage.Counting)
			return;

		const timer = window.setInterval(() => {
			if (!focusInPlayerOption())
				setStage(CollapseStage.Collapsed);
		}, inMilliseconds(musicSettings.playerCollapseDelay));
		return () => window.clearInterval(timer);
	}, [stage]);

	const collapsed = stage === CollapseStage.Collapsed;
	return {
		available: trackId !== null && stage !== CollapseStage.AwaitingStart,
		collapsed,
		toggle: () => setStage(collapsed ? CollapseStage.KeptOpen : CollapseStage.Collapsed),
	};
}
