import { uniform } from "three/tsl";
import { describe, expect, it } from "vitest";
import { evaluateFloat } from "../../test/evaluateNode";
import { SeededRandom } from "../procedural/seededRandom";
import { barkSeed, noTree } from "./BarkMaterial";

describe("barkSeed", () => {
	// Every choice the bark makes, such as rough bark or a scribbly gum, comes from this seed, so a stub that gives the
	// same seed as its tree makes the same choices.
	it("gives a stub the seed of the tree it is on", () => {
		const random = new SeededRandom(3);
		for (let i = 0; i < 50; i++) {
			const tree = random.next();
			const stub = random.next();

			expect(evaluateFloat(barkSeed(uniform(tree), uniform(stub)))).toBe(evaluateFloat(barkSeed(uniform(tree), uniform(tree))));
		}
	});

	it("gives a stump, which is part of no tree, its own seed", () => {
		expect(evaluateFloat(barkSeed(uniform(noTree), uniform(0.25)))).toBe(0.25);
	});
});
