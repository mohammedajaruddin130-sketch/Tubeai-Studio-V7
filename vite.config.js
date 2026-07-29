import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Forward API calls to the local Express proxy (server/index.js)
      // so the browser never talks to api.anthropic.com or holds a key.
      "/api": "http://localhost:3001",
    },
  },
})
