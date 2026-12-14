/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Solo en desarrollo (`vite` / `npm run dev`): sirve los PDF de prueba de la
 * carpeta local "datos temporales" en /__dev/datos/<archivo>. Esa carpeta no se
 * sube a git y este plugin no corre en el build, así que en producción no existe.
 */
function devTestData(): Plugin {
  const dir = resolve(__dirname, 'datos temporales')
  return {
    name: 'brody-dev-test-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/datos/', (req, res, next) => {
        const name = decodeURIComponent((req.url ?? '').replace(/^\/+/, '').split('?')[0])
        const file = join(dir, name)
        if (!name || name.includes('..') || !file.startsWith(dir) || !existsSync(file)) return next()
        res.setHeader('Content-Type', 'application/pdf')
        res.end(readFileSync(file))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    devTestData(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registramos el SW desde main.tsx con el módulo virtual (recarga sola al
      // haber versión nueva) y silenciamos errores de registro (in-app / iOS).
      injectRegister: false,
      // El SW nuevo toma control de inmediato y limpia cachés viejos → evita que
      // una PWA instalada quede pegada en una versión antigua (pantalla en blanco).
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        // El visor de PDF y la exportación solo se usan en PC y se cargan al
        // abrir un documento: no se descargan de antemano en el celular.
        globIgnores: ['**/pdfjs-*.js', '**/pdf-lib-*.js', '**/pdf.worker*'],
      },
      includeAssets: ['logoapp.png'],
      manifest: {
        name: 'Brody',
        short_name: 'Brody',
        description: 'Brody — tu asistente de notas para estudiantes',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'logoapp.png', sizes: '192x192', type: 'image/png' },
          { src: 'logoapp.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'logoapp.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  // El build de producción minifica JS/CSS y NO emite source maps → el código
  // queda ofuscado/ilegible (no se puede "robar" el fuente legible).
  build: {
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: { pdfjs: ['pdfjs-dist'], 'pdf-lib': ['pdf-lib'] },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
