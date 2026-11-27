import { Camera, Matrix4, Quaternion, Vector3 } from "three";

const tempPosition = new Vector3();
const tempQuaternion = new Quaternion();
const tempScale = new Vector3();

export class CameraTracker {
	private camera?: Camera;
	private readonly position = new Vector3();
	private readonly quaternion = new Quaternion();
	private readonly projection = new Matrix4();

	testChanged(camera: Camera): boolean {
		camera.updateWorldMatrix(true, false);
		camera.matrixWorld.decompose(tempPosition, tempQuaternion, tempScale);
		if (this.camera !== camera || !this.projection.equals(camera.projectionMatrix) ||
			tempPosition.distanceTo(this.position) > 0.0005 || tempQuaternion.angleTo(this.quaternion) > 0.0005) {
			this.camera = camera;
			this.position.copy(tempPosition);
			this.quaternion.copy(tempQuaternion);
			this.projection.copy(camera.projectionMatrix);
			return true;
		}
		return false;
	}
}
