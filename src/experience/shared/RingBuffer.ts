// Fixed-capacity buffer of pre-allocated slots. Writing reuses the oldest slot, so steady-state use never allocates.
export class RingBuffer<T> {
	private readonly _slots: T[];
	private _start = 0;
	private _size = 0;

	constructor(capacity: number, create: () => T) {
		if (!Number.isInteger(capacity) || capacity < 1)
			throw new RangeError(`RingBuffer capacity must be a positive integer, not ${capacity}.`);

		this._slots = Array.from({ length: capacity }, create);
	}

	get capacity(): number {
		return this._slots.length;
	}

	get size(): number {
		return this._size;
	}

	push(): T {
		const capacity = this._slots.length;
		let index: number;
		if (this._size < capacity) {
			index = (this._start + this._size) % capacity;
			this._size++;
		} else {
			index = this._start;
			this._start = (this._start + 1) % capacity;
		}
		return this.slotAt(index);
	}

	// Index 0 is the oldest item.
	get(index: number): T {
		if (index < 0 || index >= this._size)
			throw new RangeError(`RingBuffer index ${index} is outside 0..${this._size - 1}.`);

		return this.slotAt((this._start + index) % this._slots.length);
	}

	newest(): T | undefined {
		return this._size === 0 ? undefined : this.get(this._size - 1);
	}

	dropOldest(count = 1): void {
		const dropped = Math.min(count, this._size);
		this._start = (this._start + dropped) % this._slots.length;
		this._size -= dropped;
	}

	private slotAt(index: number): T {
		const slot = this._slots[index];
		if (slot === undefined)
			throw new RangeError(`RingBuffer slot ${index} does not exist.`);

		return slot;
	}
}
