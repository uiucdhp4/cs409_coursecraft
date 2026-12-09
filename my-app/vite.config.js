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
