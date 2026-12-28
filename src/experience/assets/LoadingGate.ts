// Opens once nothing has been downloading for a run of consecutive frames. A run rather than a single frame matters
// because one download often starts another, and textures that have just arrived compile new shaders on the next
// frames. Once open it stays open.
export class LoadingGate {
	private _quietFrames = 0;
	private _open = false;

	update(pending: number, settleFrames: number): boolean {
		if (this._open)
			return true;

		this._quietFrames = pending === 0 ? this._quietFrames + 1 : 0;
		this._open = this._quietFrames >= settleFrames;
		return this._open;
	}
}
