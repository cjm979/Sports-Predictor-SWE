import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const frontendDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  // API_TARGET belongs to the server proxy; never expose it in client code.
  const env = loadEnv(mode, frontendDir, "API_");
  const target = process.env.API_TARGET || env.API_TARGET || "http://127.0.0.1:5000";
  const url = new URL(target);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("API_TARGET must be an http:// or https:// backend URL");
  }
  return {
    plugins: [react()],
    test: {
      environment: "jsdom",
      setupFiles: "./src/test/setup.js",
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target,
          timeout: 10000,
          proxyTimeout: 10000,
        },
      },
    },
  };
});
