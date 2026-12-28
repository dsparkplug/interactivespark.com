import { QualityLevel } from "../types/QualityLevel";
import { higherQuality, lowerQuality } from "./qualitySteps";
import type { QualitySettings } from "./schema";

// Chooses the quality level from the frame rate. It steps down as soon as one sample is slow, straight to Low when the
// sample is very slow, and steps up only after a long stretch of headroom. A level it stepped up to falls back only to
// the level it came from, which is known to run well, and a level it has stepped down from is tried again only
// `retries` times, because each failed try costs the visitor a slow patch. A step down that leaves the frame rate
// slow and no faster by `minimumGain` means a display or power-saving cap holds the frame rate rather than the work,
// so the governor returns to the level it left and stops stepping down for the visit.
export class QualityGovernor {
	private _waited = 0;
	private _started = false;
	private _settle = 0;
	private _frames = 0;
	private _elapsed = 0;
	private _headroom = 0;
	private _steppedUp = false;
	private _steppedDownFrom: { level: QualityLevel; fps: number } | null = null;
	private _capped = false;
	private readonly _failures: Record<QualityLevel, number> = {
		[QualityLevel.Low]: 0,
		[QualityLevel.Medium]: 0,
		[QualityLevel.High]: 0,
	};

	// Waits for the start time again, as after a restart, but remembers the levels that have failed.
	startAgain(): void {
		this._waited = 0;
		this._started = false;
		this._settle = 0;
		this._headroom = 0;
		this.restartSample();
	}

	update(delta: number, level: QualityLevel, settings: QualitySettings): QualityLevel {
		if (!Number.isFinite(delta))
			return level;
		if (!this._started) {
			this._waited += delta;
			if (this._waited < settings.startSeconds)
				return level;

			this._started = true;
		}
		if (this._settle > 0) {
			this._settle -= delta;
			return level;
		}

		// A stall or the gap while the tab was hidden counts as one long frame, not as the time of many slow ones.
		this._frames++;
		this._elapsed += Math.min(delta, settings.longestFrame);
		if (this._elapsed < settings.sampleSeconds)
			return level;

		const fps = this._frames / this._elapsed;
		this._headroom = fps >= settings.upperFps ? this._headroom + this._elapsed : 0;
		this.restartSample();

		const next = this.choose(fps, level, settings);
		if (next !== level) {
			this._settle = settings.settleSeconds;
			this._headroom = 0;
		}
		return next;
	}

	private choose(fps: number, level: QualityLevel, settings: QualitySettings): QualityLevel {
		const steppedDownFrom = this._steppedDownFrom;
		this._steppedDownFrom = null;
		if (steppedDownFrom && fps < settings.lowerFps && fps < steppedDownFrom.fps * (1 + settings.minimumGain)) {
			this._capped = true;
			this._failures[steppedDownFrom.level]--;
			return steppedDownFrom.level;
		}
		if (fps < settings.lowerFps) {
			if (this._capped && !this._steppedUp)
				return level;

			const severe = fps < settings.severeFps && !this._steppedUp;
			const next = severe ? QualityLevel.Low : lowerQuality(level);
			if (next !== level)
				this._failures[level]++;
			// A severe drop, or a fall back to the level a step up came from, is not taken for a cap.
			if (next !== level && !severe && !this._steppedUp)
				this._steppedDownFrom = { level, fps };
			this._steppedUp = false;
			return next;
		}

		const next = higherQuality(level);
		if (next === level || this._headroom < settings.headroomSeconds || this._failures[next] > settings.retries)
			return level;

		this._steppedUp = true;
		return next;
	}

	private restartSample(): void {
		this._frames = 0;
		this._elapsed = 0;
	}
}
