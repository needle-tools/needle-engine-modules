import { Behaviour, serializable, type Context } from "@needle-tools/engine";
import { BlurredEnvMapGenerator, WebGPUPathTracer } from "three-gpu-pathtracer/webgpu";
import { Color, CubeUVReflectionMapping, Scene, type Camera, type Texture } from "three";

import { CameraTracker } from "./CameraTracker.js";

export class Pathtracing extends Behaviour {

	/** Retained for existing scenes. The native tracer owns its acceleration structures. */
	@serializable()
	useWorker: boolean = true;

	private tracer?: WebGPUPathTracer;
	private renderer?: Context["renderer"];
	private camera?: Camera;
	private environment?: Texture | null;
	private environmentVersion = -1;
	private sceneView?: Scene;
	private convertedEnvironment?: Texture;
	private fallbackNotice?: HTMLElement;
	private generation = 0;
	private initializing = false;
	private initializationFailed = false;
	private initialization: Promise<void> = Promise.resolve();
	private sceneSettings = "";
	private readonly cameraTracker = new CameraTracker();

	/** Resolves once the enabled component has prepared its scene. */
	get initialized() { return this.initialization; }

	private readonly renderSample = () => {
		if (!this.activeAndEnabled || this.context.isInXR) return;
		const source = this.context.scene;
		if (this.context.renderer !== this.renderer || this.environment !== source.environment ||
			this.environmentVersion !== (source.environment?.version ?? -1)) {
			this.refreshScene();
			return;
		}
		if (!this.tracer) {
			if (!this.initializing && !this.fallbackNotice && !this.initializationFailed) this.refreshScene();
			return;
		}
		const camera = this.context.mainCamera;
		if (!camera) return;
		if (this.camera !== camera) {
			this.camera = camera;
			this.tracer.setCamera(camera);
			this.cameraTracker.testChanged(camera);
		}
		else if (this.cameraTracker.testChanged(camera)) this.tracer.updateCamera();
		const settings = [source.environmentIntensity, source.environmentRotation.toArray(),
			source.backgroundIntensity, source.backgroundRotation.toArray(), source.backgroundBlurriness,
			source.background instanceof Color ? source.background.getHexString() : source.background?.uuid,
			source.background instanceof Color ? 0 : source.background?.version].join(":");
		if (settings !== this.sceneSettings) {
			this.sceneSettings = settings;
			this.copySceneSettings();
			this.tracer.updateEnvironment();
		}
		this.tracer.renderSample();
	};

	toggleComponent() { this.enabled = !this.enabled; }

	onEnable() {
		this.context.post_render_callbacks.push(this.renderSample);
		this.refreshScene();
	}

	onDisable() {
		const callbacks = this.context.post_render_callbacks;
		const index = callbacks.indexOf(this.renderSample);
		if (index >= 0) callbacks.splice(index, 1);
		this.release();
	}

	onDestroy() { this.onDisable(); }

	/** Rebuild after geometry, material or light changes. Camera and environment changes are tracked automatically. */
	refreshScene() {
		this.release();
		this.initializationFailed = false;
		this.initialization = this.initialize();
		this.initialization.catch(error => {
			this.initializationFailed = true;
			this.renderer = this.context.renderer;
			this.environment = this.context.scene.environment;
			this.environmentVersion = this.environment?.version ?? -1;
			console.error("Path tracing initialization failed", error);
			this.dispatchMessage("Path tracing could not initialize. See the console for details.");
		});
		return this.initialization;
	}

	private async initialize() {
		if (this.context.isInXR) return;
		const renderer = this.context.renderer;
		const source = this.context.scene;
		this.renderer = renderer;
		this.environment = source.environment;
		this.environmentVersion = source.environment?.version ?? -1;
		if (!("isWebGPURenderer" in renderer) || renderer.isWebGPURenderer !== true ||
			!("isWebGPUBackend" in renderer.backend) || renderer.backend.isWebGPUBackend !== true) {
			const message = "Path tracing requires WebGPU. Showing raster rendering on this platform.";
			this.dispatchMessage(message);
			this.fallbackNotice = document.createElement("span");
			this.fallbackNotice.setAttribute("role", "status");
			this.fallbackNotice.textContent = message;
			this.context.menu.appendChild(this.fallbackNotice);
			return;
		}
		const generation = this.generation;
		this.initializing = true;
		this.dispatchMessage("Building path tracing scene…");
		try {
			if (source.environment?.mapping === CubeUVReflectionMapping) {
				// The tracer consumes equirectangular radiance rather than the engine's PMREM atlas.
				const generator = new BlurredEnvMapGenerator(renderer);
				let converted: Texture;
				try { converted = await generator.generate(source.environment, 0, 512, 256); }
				finally { generator.dispose(); }
				if (generation !== this.generation) { converted.dispose(); return; }
				this.convertedEnvironment = converted;
			}
			const camera = this.context.mainCamera;
			if (!camera) return;
			this.sceneView = new Scene();
			// Share the scene's objects without reparenting or changing its environment texture.
			this.sceneView.children = source.children.slice();
			this.copySceneSettings();
			this.camera = camera;
			this.tracer = new WebGPUPathTracer(renderer);
			this.tracer.maxBounces = 3;
			this.tracer.filterGlossyFactor = 0.5;
			this.tracer.multipleImportanceSampling = true;
			this.tracer.renderScale = 1 / Math.max(1, window.devicePixelRatio);
			this.tracer.setScene(this.sceneView, camera);
			this.cameraTracker.testChanged(camera);
			this.dispatchMessage("Rendering.");
		}
		catch (error) {
			if (generation !== this.generation) return;
			this.release();
			throw error;
		}
		finally {
			if (generation === this.generation) this.initializing = false;
		}
	}

	private copySceneSettings() {
		const target = this.sceneView;
		if (!target) return;
		const source = this.context.scene;
		target.environment = this.convertedEnvironment ?? source.environment;
		target.environmentIntensity = source.environmentIntensity;
		target.environmentRotation.copy(source.environmentRotation);
		target.background = source.background === source.environment && this.convertedEnvironment ? this.convertedEnvironment : source.background;
		target.backgroundIntensity = source.backgroundIntensity;
		target.backgroundRotation.copy(source.backgroundRotation);
		target.backgroundBlurriness = source.backgroundBlurriness;
	}

	dispatchMessage(message: string) {
		this.dispatchEvent(new CustomEvent("loading-message", { detail: { message } }));
	}

	private release() {
		this.generation++;
		this.initializing = false;
		this.fallbackNotice?.remove();
		this.fallbackNotice = undefined;
		this.tracer?.dispose();
		this.tracer = undefined;
		this.convertedEnvironment?.dispose();
		this.convertedEnvironment = undefined;
		this.sceneView = undefined;
		this.renderer = undefined;
		this.camera = undefined;
		this.sceneSettings = "";
	}
}
