import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the same build work on GitHub Pages under any repository name.
export default defineConfig({
  base: "./",
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [react()],
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
  build: { target: "esnext", chunkSizeWarningLimit: 4000 },
});
