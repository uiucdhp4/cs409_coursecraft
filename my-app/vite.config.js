import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiProxy = {
  "/api/course-explorer": {
    target: "https://courses.illinois.edu",
    changeOrigin: true,
    secure: true,
    rewrite: (path) =>
      path.replace(/^\/api\/course-explorer/, "/cisapp/explorer"),
  },
  "/api": {
    target: "http://localhost:3000",
    changeOrigin: true,
    // The browser talks to Vite on the same origin; do not forward Vite's
    // development origin to the backend as though it were a direct client.
    configure(proxy) {
      proxy.on("proxyReq", (proxyReq) => proxyReq.removeHeader("origin"));
    },
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
});
