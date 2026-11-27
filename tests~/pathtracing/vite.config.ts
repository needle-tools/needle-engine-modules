import { defineConfig } from "vite";
import { needleDefines, needleViteAlias } from "@needle-tools/engine/vite";

export default defineConfig(({ command }) => ({
	plugins: [needleDefines(command, {}, {}), needleViteAlias(command, {}, {})],
	resolve: { dedupe: ["@needle-tools/engine", "three", "three-mesh-bvh", "three-gpu-pathtracer"] },
	esbuild: { tsconfigRaw: { compilerOptions: { experimentalDecorators: true } } },
}));
