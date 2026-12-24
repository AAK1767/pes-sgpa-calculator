import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { randomBytes } from 'node:crypto'
import { createPesuPortalHandler } from './api/pesu-portal.js'

// The /api/* serverless functions only run on Vercel (or under `vercel dev`), NOT under
// `vite dev`. So during local dev we proxy the PESU auth call straight to the upstream
// PESUAuth service. This is dev-only — in production Vercel serves api/pesu-auth.js.
// Override the target with the PESU_AUTH_URL env var if you self-host the service.
const PESU_AUTH_TARGET = process.env.PESU_AUTH_URL || 'https://pesuauth.onrender.com'

// Dev-only middleware for /api/pesu-portal. Unlike /api/pesu-auth (a simple URL proxy),
// fetching timetable/attendance/results is multi-step server logic, so we run the real
// handler in-process during `vite dev`. In production Vercel serves api/pesu-portal.js.
function pesuPortalDevPlugin() {
  return {
    name: 'pesu-portal-dev',
    configureServer(server) {
      const handler = createPesuPortalHandler({
        secret: process.env.PESU_SESSION_SECRET || randomBytes(32).toString('hex'),
        secure: false,
      })
      server.middlewares.use('/api/pesu-portal', async (req, res) => {
        if (req.method === 'POST') {
          try {
            let raw = ''
            for await (const chunk of req) raw += chunk
            req.body = JSON.parse(raw || '{}')
          } catch {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ ok: false, error: 'Invalid JSON.' }))
            return
          }
        }
        await handler(req, res)
      })
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    proxy: {
      '/api/pesu-auth': {
        target: PESU_AUTH_TARGET,
        changeOrigin: true,
        secure: true,
        // The upstream endpoint is /authenticate; our app calls /api/pesu-auth.
        rewrite: () => '/authenticate',
      },
    },
  },
  plugins: [
    pesuPortalDevPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        // Bulk material exports fetch source documents from the portal on demand.
        // Keep the MCQ exporter cached so a loaded quiz can still be exported offline.
        globIgnores: ['**/index.html', '**/materialExport-*.js'],
      },
      includeAssets: ['logo.png', 'favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        name: 'PESU Perch',
        short_name: 'PESU Perch',
        description: 'SGPA and CGPA calculators, attendance planning, and PESU Academy tools.',
        theme_color: '#ffffff',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
})
