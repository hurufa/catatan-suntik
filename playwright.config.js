// Purpose: browser test settings: a phone-sized screen, Indonesian locale, fixed time zone.
// Run: npm run e2e (set CHROMIUM_PATH to use a browser that is already installed)
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'line',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:4173/catatan-suntik/',
    locale: 'id-ID',
    timezoneId: 'Asia/Makassar',
    serviceWorkers: 'block',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: { command: 'npm start', url: 'http://localhost:4173/catatan-suntik/js/model.js', reuseExistingServer: true },
})
