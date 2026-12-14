import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      manifest: {
        name: 'Toca — lista da casa',
        short_name: 'Toca',
        description: 'Uma lista de compras simples para cuidar da casa junto.',
        theme_color: '#5d6d3e',
        background_color: '#f8f6ee',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/toca-logo-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/toca-logo-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
})
