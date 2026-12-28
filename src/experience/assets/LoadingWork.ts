// Counts the work that should finish behind the loading screen, such as models waiting to be drawn once so their
// shaders compile before they can appear in front of the visitor.
export class LoadingWork {
	private readonly _sources: (() => number)[] = [];

	get pending(): number {
		let total = 0;
		for (const source of this._sources)
			total += source();
		return total;
	}

	add(source: () => number): () => void {
		this._sources.push(source);
		return () => {
			const index = this._sources.indexOf(source);
			if (index >= 0)
				this._sources.splice(index, 1);
		};
	}
}
