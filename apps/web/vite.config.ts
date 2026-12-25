import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const SERVER_URL = process.env.DEV_SERVER_URL ?? "http://127.0.0.1:4310";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // The files of the typefaces keep their names, in the folder `fonts`.
        // The emails of the site use them from that address.
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith(".woff2"))
            ? "fonts/[name][extname]"
            : "assets/[name]-[hash][extname]",
      },
    },
  },
  server: {
    port: 4300,
    strictPort: true,
    proxy: { "/api": SERVER_URL },
  },
});
