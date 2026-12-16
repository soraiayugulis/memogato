import { defineConfig } from '@playwright/test';

import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MEMOGATO_TEST_PORT || 4173);
const SERVER_SCRIPT = fileURLToPath(new URL('../tests/ui/serve.js', import.meta.url));

export default defineConfig({
  testDir: '../tests/ui',
  timeout: 30000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'pt-BR',
    viewport: { width: 1440, height: 900 }
  },
  webServer: {
    command: `node "${SERVER_SCRIPT}"`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: true,
    env: { MEMOGATO_TEST_PORT: String(PORT) }
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } }
  ]
});
