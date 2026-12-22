import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

// Byggets namn ingår i cachenyckeln för sparade sidor (src/lib/kantcache.ts).
const BYGGE = (process.env.GITHUB_SHA ?? String(Date.now())).slice(0, 13);

export default defineConfig({
  define: { __BYGGE__: JSON.stringify(BYGGE) },
  plugins: [
    tailwindcss(),
    tsconfigPaths(),
    tanstackStart({
      server: { entry: "server" },
    }),
    react(),
    cloudflare({
      viteEnvironment: { name: "ssr" },
    }),
  ],
});
