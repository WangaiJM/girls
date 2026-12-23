import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Not Vite's usual 5173: Windows reserves a block of ports (here 5133-5232) for
    // Hyper-V/WSL, and Vite can't use a reserved port ("listen EACCES").
    port: 5300,
    // In development, forward API calls to the Express backend.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
