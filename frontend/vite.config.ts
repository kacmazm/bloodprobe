import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import { loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "BLOODPROBE_");
  return {
    base: env.BLOODPROBE_BASE_PATH || "/",
    plugins: [react(), tailwindcss()],
    server: {
      host: "127.0.0.1",
      proxy: {
        "/api": {
          target: env.BLOODPROBE_API_ORIGIN ?? "http://127.0.0.1:8787",
          changeOrigin: true,
        },
      },
    },
    build: {
      sourcemap: false,
      emptyOutDir: true,
      rollupOptions: { input: { main: resolve(process.cwd(), "index.html"), demo: resolve(process.cwd(), "demo/index.html") } },
    },
  };
});
