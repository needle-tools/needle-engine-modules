import { defineConfig } from "@playwright/test";

export default defineConfig({
	testMatch: "renderer.spec.ts",
	timeout: 60_000,
	workers: 1,
	reporter: "list",
	use: { channel: "chrome", baseURL: "http://127.0.0.1:45106" },
	projects: [{ name: "webgpu" }, { name: "webgl2" }],
	webServer: { command: "vite build && vite preview --host 127.0.0.1 --port 45106", url: "http://127.0.0.1:45106" },
});
