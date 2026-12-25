import {defineConfig} from '@playwright/test';

// Start the locally built application first. Never point this suite at a live service.
const baseURL=process.env.ATHLETICA_TEST_URL ?? 'http://127.0.0.1:5180/';
if(!['localhost','127.0.0.1','[::1]'].includes(new URL(baseURL).hostname)) throw Error('Only loopback hosts are permitted');
export default defineConfig({
  testDir:'./e2e',
  outputDir:'./outputs/playwright',
  timeout:45000,
  expect:{timeout:6500},
  workers:2,
  reporter:'list',
  use:{
    baseURL,
    browserName:'chromium',
    channel:process.env.ATHLETICA_BROWSER ?? (process.platform==='win32'?'msedge':undefined),
    locale:'ru-RU',
    viewport:{width:1280,height:900},
    screenshot:'only-on-failure',
    trace:'retain-on-failure',
    actionTimeout:7000,
    navigationTimeout:12000,
    headless:true
  },
});
