import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// Appli Coach Sport : construite à part, publiée dans dist/sport/.
export default defineConfig({
  root: fileURLToPath(new URL('./sport', import.meta.url)),
  plugins: [react()],
  base: './',
  build: {
    outDir: fileURLToPath(new URL('./dist/sport', import.meta.url)),
    emptyOutDir: true,
  },
})
