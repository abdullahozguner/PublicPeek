import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
const policy =
  "default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src data:; img-src data:; worker-src blob:; connect-src 'none'"
export default defineConfig({
  // A static copy may live at the host root or any directory below it.
  base: './',
  plugins: [
    react(),
    {
      name: 'local-policy',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        },
      ],
    },
  ],
  test: { include: ['tests/**/*.test.ts'] },
  // One module ships with the app. No runtime dependency preloader is needed.
  build: { assetsInlineLimit: 0, modulePreload: false },
  preview: {
    headers: {
      'Content-Security-Policy': policy + "; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  },
})
