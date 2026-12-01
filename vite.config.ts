import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@data": fileURLToPath(new URL("./src/data", import.meta.url)),
      "@game": fileURLToPath(new URL("./src/game", import.meta.url)),
      "@state": fileURLToPath(new URL("./src/state", import.meta.url)),
      "@scenes": fileURLToPath(new URL("./src/scenes", import.meta.url)),
      "@audio": fileURLToPath(new URL("./src/audio", import.meta.url)),
      "@sb": fileURLToPath(new URL("./src/supabase", import.meta.url)),
      "@i18n": fileURLToPath(new URL("./src/i18n", import.meta.url)),
    },
  },

  server: {
    port: 5173,
    strictPort: false,
    open: false,
  },

  build: {
    target: "es2022",
    sourcemap: true,
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ["phaser"],
          supabase: ["@supabase/supabase-js"],
          audio: ["howler"],
        },
      },
    },
  },

  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon-32.png", "favicon-64.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable.png", "assets/brand/juragan-logo.png"],
      manifest: {
        name: "Juragan",
        short_name: "Juragan",
        description: "Dari warung ke waralaba: bangun kerajaan kuliner Nusantara.",
        lang: "id",
        theme_color: "#F5B82E",
        background_color: "#FDDC8D",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icon-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ogg,webp,woff2}"],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
});
