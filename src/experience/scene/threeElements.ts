import { extend, type ThreeToJSXElements } from "@react-three/fiber";
import * as THREE from "three/webgpu";

// PMREMGenerator has different types in three and three/webgpu, and nothing here uses it as an element.
declare module "@react-three/fiber" {
	interface ThreeElements extends Omit<ThreeToJSXElements<typeof THREE>, "pMREMGenerator"> {}
}

// The node renderer only understands node materials, so JSX elements must resolve to the three/webgpu classes.
extend(THREE as unknown as Parameters<typeof extend>[0]);
