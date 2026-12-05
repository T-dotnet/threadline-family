import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  envDir: false,
  cacheDir: "/private/tmp/threadline-family-release-5197/vite-cache",
  plugins: [react(), tailwindcss()],
  define: {
    "import.meta.env.MODE": JSON.stringify("test"),
    "import.meta.env.VITE_THREAD_CHAPTERS": JSON.stringify("true"),
    "import.meta.env.VITE_NAVIGATOR_IMPORT_ENABLED": JSON.stringify("true"),
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(""),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(""),
  },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: [
      { find: /^(?:.*\/)?use-demo(?:\.tsx)?$/, replacement: fileURLToPath(new URL("./use-demo.tsx", import.meta.url)) },
      { find: "../domain/review", replacement: fileURLToPath(new URL("./review-preview.ts", import.meta.url)) },
      { find: /^(?:.*\/)?lib\/supabase(?:\.ts)?$/, replacement: fileURLToPath(new URL("./supabase.ts", import.meta.url)) },
    ],
  },
  server: { host: "127.0.0.1", port: 5189, strictPort: true },
  build: { outDir: "site", emptyOutDir: true },
});
