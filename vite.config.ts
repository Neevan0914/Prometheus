import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages serves the app from /Prometheus/, so asset paths must be relative.
  base: './',
  plugins: [react()],
})
