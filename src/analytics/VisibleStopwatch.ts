// Counts only the time the page is visible. A tab opened in the background draws no frames, so its hidden time is
// neither time spent loading nor a reason to give up waiting.
export class VisibleStopwatch {
	private readonly _now: () => number;
	private readonly _onChange: (() => void) | undefined;
	private _total = 0;
	private _since: number | null = null;

	constructor(now: () => number = () => performance.now(), onChange?: () => void) {
		this._now = now;
		this._onChange = onChange;
		if (document.visibilityState !== "hidden")
			this._since = now();
		document.addEventListener("visibilitychange", this.handleVisibility);
	}

	get running(): boolean {
		return this._since !== null;
	}

	get elapsed(): number {
		return this._total + (this._since === null ? 0 : this._now() - this._since);
	}

	stop(): void {
		document.removeEventListener("visibilitychange", this.handleVisibility);
	}

	private readonly handleVisibility = (): void => {
		if (document.visibilityState === "hidden") {
			if (this._since !== null)
				this._total += this._now() - this._since;
			this._since = null;
		} else {
			this._since ??= this._now();
		}
		this._onChange?.();
	};
}
