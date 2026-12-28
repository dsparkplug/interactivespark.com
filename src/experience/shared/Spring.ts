export class Spring {
	value: number;
	velocity = 0;

	constructor(initial = 0) {
		this.value = initial;
	}

	// Critically damped spring with an exact closed-form step, so it is stable at any frame rate.
	step(target: number, omega: number, dt: number): number {
		const decay = Math.exp(-omega * dt);
		const offset = this.value - target;
		const impulse = (this.velocity + omega * offset) * dt;
		this.velocity = (this.velocity - omega * impulse) * decay;
		this.value = target + (offset + impulse) * decay;
		return this.value;
	}

	reset(value: number): void {
		this.value = value;
		this.velocity = 0;
	}
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
	return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
