import { addComponent, Context, destroy } from "@needle-tools/engine";
import { BoxGeometry, Color, DataTexture, DirectionalLight, EquirectangularReflectionMapping, Mesh, MeshStandardMaterial, PerspectiveCamera } from "three";
import { PMREMGenerator } from "three/webgpu";
import { Pathtracing } from "../../package/Pathtracing/Needle.Pathtracing~/Pathtracing.js";
import { CameraTracker } from "../../package/Pathtracing/Needle.Pathtracing~/CameraTracker.js";

const camera = new PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 0, 4);
const domElement = document.createElement("div");
domElement.style.width = domElement.style.height = "128px";
document.body.appendChild(domElement);
const context = new Context({ camera, domElement });
Context.Current = context;
context.runInBackground = true;
const selected = await context.createNewRenderer({ forceWebGL: new URLSearchParams(location.search).has("webgl") });
if (!("isWebGPURenderer" in selected)) throw new Error("This fixture requires the unified renderer.");
const renderer = selected;

renderer.setSize(128, 128);
domElement.appendChild(renderer.domElement);
context.scene.background = new Color(0.1, 0.1, 0.1);
const cube = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: 0xcc9922, roughness: 0.4 }));
context.scene.add(cube);
const light = new DirectionalLight(0xffffff, 3);
light.position.set(2, 5, 3);
context.scene.add(light);

async function render() {
	await new Promise(resolve => requestAnimationFrame(resolve));
	context.update(performance.now());
}
async function checksum() {
	await render();
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 128;
	const draw = canvas.getContext("2d")!;
	draw.drawImage(renderer.domElement, 0, 0);
	return draw.getImageData(0, 0, 128, 128).data.reduce((sum, byte, index) => (sum + byte * (index % 997)) >>> 0, 0);
}

async function trace() {
	const pixels = new Uint8Array(256 * 128 * 4).fill(255);
	const environment = new DataTexture(pixels, 256, 128);
	environment.mapping = EquirectangularReflectionMapping;
	environment.needsUpdate = true;
	const generator = new PMREMGenerator(renderer);
	const pmrem = generator.fromEquirectangular(environment);
	context.scene.environment = pmrem.texture;
	const raster = await checksum();
	const callbacks = context.post_render_callbacks.length;
	const component = addComponent(cube, Pathtracing);
	await render();
	await component.initialized;
	const webgpu = "isWebGPUBackend" in renderer.backend && renderer.backend.isWebGPUBackend === true;
	let traced = raster;
	if (webgpu) {
		const end = performance.now() + 20_000;
		while (traced === raster && performance.now() < end) traced = await checksum();
	}
	else traced = await checksum();
	const menu = domElement.querySelector("needle-menu");
	const notice = menu?.shadowRoot?.textContent ?? menu?.textContent ?? "";
	const unchangedEnvironment = context.scene.environment === pmrem.texture;
	component.enabled = false;
	const restored = await checksum();
	const cleaned = context.post_render_callbacks.length === callbacks;
	const noticeRemoved = !(menu?.shadowRoot?.textContent ?? menu?.textContent)?.includes("Path tracing requires WebGPU");
	destroy(component);
	context.scene.environment = null;
	pmrem.dispose();
	generator.dispose();
	environment.dispose();
	return { webgpu, raster, traced, restored, notice, cleaned, noticeRemoved, unchangedEnvironment };
}

function cameraTracking() {
	const tracker = new CameraTracker();
	const first = tracker.testChanged(camera), stable = tracker.testChanged(camera);
	camera.zoom = 1.5;
	camera.updateProjectionMatrix();
	return { first, stable, projectionChanged: tracker.testChanged(camera) };
}

export const pathtracing = { trace, cameraTracking };
declare global { interface Window { pathtracing: typeof pathtracing; } }
Object.assign(window, { pathtracing });
