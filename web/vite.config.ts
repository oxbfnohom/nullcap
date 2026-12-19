import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom"],
          "vendor-motion": ["framer-motion"],
          "vendor-icons": ["lucide-react"],
          "vendor-qr": ["qrcode"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:4020",
      "/facilitator": "http://localhost:4020",
      "/observer": "http://localhost:4020",
      "/gateway": "http://localhost:4020",
      "/mcp": "http://localhost:4020",
      "/rpc": "http://localhost:4020",
      "/openapi.json": "http://localhost:4020",
      "/.well-known": "http://localhost:4020"
    }
  }
});
