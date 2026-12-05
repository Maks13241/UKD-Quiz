import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// base './' + HashRouter => works from any sub-path (GitHub Pages, Netlify, Cloudflare Pages)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2020', chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { pdf: ['pdfjs-dist'], react: ['react', 'react-dom', 'react-router-dom'] } } } },
})
