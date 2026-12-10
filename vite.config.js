import { defineConfig } from 'vite'

export default defineConfig({
  base: process.env.PAGES_BASE || '/',
  build: { chunkSizeWarningLimit: 1500, target: 'es2022' },
})
