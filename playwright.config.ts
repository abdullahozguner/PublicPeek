import { defineConfig } from '@playwright/test'
const channel = process.env.PEEK_CHANNEL || 'chrome'
const engine = channel === 'firefox' || channel === 'webkit' ? channel : 'chromium'
export default defineConfig({
  // Native directory drag injection uses CDP. Touch emulation is verified in Chromium.
  grepInvert:
    engine === 'chromium'
      ? undefined
      : /native directory drag|across multiple batches|phone touch controls/,
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4189',
    browserName: engine,
    channel: engine === 'chromium' && channel !== 'chromium' ? channel : undefined,
    colorScheme: 'light',
    viewport: { width: 1440, height: 936 },
    trace: 'off',
  },
  globalSetup: './tests/setup.ts',
})
