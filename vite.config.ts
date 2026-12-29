import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['paw.svg'],
      manifest: {
        name: 'Das Herz des DonnerClans',
        short_name: 'DonnerClan',
        description: 'Ein offlinefähiges Waldabenteuer mit deiner Clankatze.',
        theme_color: '#f3f0e7',
        background_color: '#f3f0e7',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/paw.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
