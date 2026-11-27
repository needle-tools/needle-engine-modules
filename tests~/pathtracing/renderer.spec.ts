import type {} from "./fixture.js";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }, info) => {
	await page.goto(info.project.name === "webgl2" ? "/?webgl" : "/");
	await page.waitForFunction(() => "pathtracing" in window);
});

test("traces on WebGPU and preserves raster rendering with a notice on WebGL2", async ({ page }, info) => {
	const errors: string[] = [];
	page.on("pageerror", error => errors.push(String(error)));
	page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
	const result = await page.evaluate(() => window.pathtracing.trace());
	expect(result.webgpu).toBe(info.project.name === "webgpu");
	if (result.webgpu) expect(result.traced).not.toBe(result.raster);
	else {
		expect(result.traced).toBe(result.raster);
		expect(result.notice).toContain("Path tracing requires WebGPU");
	}
	expect(result.unchangedEnvironment).toBe(true);
	expect(result.cleaned).toBe(true);
	expect(result.restored).toBe(result.raster);
	expect(result.noticeRemoved).toBe(true);
	expect(errors).toEqual([]);
});

test("resets accumulation when the camera projection changes", async ({ page }) => {
	expect(await page.evaluate(() => window.pathtracing.cameraTracking())).toEqual({ first: true, stable: false, projectionChanged: true });
});
