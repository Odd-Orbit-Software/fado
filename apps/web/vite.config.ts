import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const SERVER_URL = process.env.DEV_SERVER_URL ?? "http://127.0.0.1:4310";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4300,
    strictPort: true,
    proxy: { "/api": SERVER_URL },
  },
});
