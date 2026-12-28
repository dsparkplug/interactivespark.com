// Anything that can say how high the ground is at a point.
export interface HeightField {
	heightAt(x: number, z: number): number;
}
