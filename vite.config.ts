import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      manifest: {
        name: "Bloom · Daily companion",
        short_name: "Bloom",
        theme_color: "#315b48",
        background_color: "#faf9f4",
        display: "standalone",
        icons: [192, 512].map((n) => ({
          src: n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,webp,woff2}"],
        maximumFileSizeToCacheInBytes: 8000000,
      },
    }),
  ],
});
