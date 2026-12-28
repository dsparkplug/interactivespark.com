import type { ReactNode } from "react";
import { PerspectiveCamera } from "three/webgpu";
import { useExperience } from "./ExperienceContext";
import { simulationPriority } from "./SimulationDriver";
import { useSafeFrame } from "./useSafeFrame";

export function CameraController(): ReactNode {
	const { simulation, config } = useExperience();

	useSafeFrame((state) => {
		const camera = state.camera;
		const rig = simulation.rig;
		camera.position.set(rig.position.x, rig.position.y, rig.position.z);
		camera.up.set(rig.up.x, rig.up.y, rig.up.z);
		camera.lookAt(rig.target.x, rig.target.y, rig.target.z);
		const faint = simulation.discoveries.faint;
		if (faint.shown) {
			camera.rotateY(-faint.yaw);
			camera.rotateX(faint.pitch);
			camera.rotateZ(-faint.roll);
		}

		const fov = config.current.travel.fov;
		if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
			camera.fov = fov;
			camera.updateProjectionMatrix();
		}
	}, simulationPriority + 1);

	return null;
}
