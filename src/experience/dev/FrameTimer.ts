import { GPUTimer, type WebGPURenderer } from "three/webgpu";

// stats-gl reads the GPU time from renderer.info.render.timestamp, which three leaves out, so the frame timer writes it
// there. It stays 0 on a device without timestamp queries.
interface TimedRenderInfo {
	timestamp?: number;
}

function timedInfo(renderer: WebGPURenderer): TimedRenderInfo {
	return renderer.info.render as TimedRenderInfo;
}

export function gpuFrameTime(renderer: WebGPURenderer): number {
	return timedInfo(renderer).timestamp ?? 0;
}

// Measures the GPU time between begin() and end(), which must enclose everything one frame draws. A measurement that
// ran on into the next frame would count the idle time between the two.
export class FrameTimer {
	private readonly _timer: GPUTimer;
	private readonly _info: TimedRenderInfo;
	private _measuring = false;
	private _stopped = false;

	constructor(renderer: WebGPURenderer) {
		this._timer = new GPUTimer(renderer);
		this._info = timedInfo(renderer);
		this._info.timestamp = 0;
	}

	begin(): void {
		if (this._stopped || this._measuring)
			return;

		this._timer.begin();
		this._measuring = true;
	}

	end(): void {
		if (this._measuring)
			this._timer.end().then(this.record, this.fail);
		this._measuring = false;
	}

	private readonly record = (result: { delta: number } | null): void => {
		if (result)
			this._info.timestamp = result.delta;
	};

	// Reading the timings back fails once the device is lost, and then stops.
	private readonly fail = (): void => {
		this._stopped = true;
	};
}
