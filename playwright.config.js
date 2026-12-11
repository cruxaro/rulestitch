import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  workers: 1,
  timeout: 35_000,
  use: {
    baseURL: 'http://127.0.0.1:8083',
    browserName: 'chromium',
    trace: 'retain-on-failure',
    actionTimeout: 7000,
  },
  webServer: {
    command: 'node server.js',
    url: 'http://127.0.0.1:8083',
    env: { PORT: '8083' },
    reuseExistingServer: false,
  },
});
