import { type PlaywrightTestProject, defineConfig, devices } from '@playwright/test';
import type { PhoneOptions } from './e2e/helpers';

const isCI = process.env['CI'] !== undefined;
const PORT = 4187; // not Vite's own 4173, which another checkout may be using

type Project = PlaywrightTestProject<PhoneOptions>;
type Device = NonNullable<(typeof devices)[string]>;

function preset(name: string): Device {
  const device = devices[name];
  if (!device)
    throw new Error(`Playwright has no preset for ${name}`);
  return device;
}

/** A phone, held in landscape. The upright tests turn it. */
const phone = (name: string, landscape: Device, upright: Device['viewport']): Project => ({
  name,
  use: { ...landscape, upright },
});
const iPhone = (name: string): Project =>
  phone(name, preset(`${name} landscape`), preset(name).viewport);

/**
 * Playwright has no iPhone Duo yet. These sizes are Safari's smallest visible area on each screen,
 * from https://webkit.org/blog/18486/webkit-features-for-safari-27-1/. Use a preset once there is one.
 */
const duo = (name: string, landscape: Device['viewport'], upright: Device['viewport']): Project =>
  phone(name, { ...preset('iPhone 17 landscape'), viewport: landscape }, upright);

/** Layout is all that differs between phones, so only one of them runs the other tests. */
const layoutOnly = (project: Project): Project => ({
  ...project,
  testMatch: /(layout|upright)\.spec\.ts/,
});
const desktop = (name: string): Project => ({
  name,
  use: { ...preset(name), viewport: { width: 1280, height: 720 } },
  testIgnore: /upright\.spec\.ts/,
});

export default defineConfig<PhoneOptions>({
  testDir: './e2e',
  fullyParallel: true,
  timeout: 60_000, // the longest test takes about 17 seconds on a slow machine
  forbidOnly: isCI,
  retries: 0, // a test that only passes sometimes should be seen
  workers: isCI ? 4 : undefined, // all of the CI machine's cores
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
  },
  projects: [
    desktop('Desktop Chrome'),
    desktop('Desktop Safari'),
    desktop('Desktop Firefox'),
    iPhone('iPhone 17e'), // the smallest iPhone
    layoutOnly(iPhone('iPhone 17')),
    layoutOnly(iPhone('iPhone Air')),
    // The iPhone 18 Pro and 18 Pro Max have no presets, but their screens are these sizes too.
    layoutOnly(iPhone('iPhone 17 Pro')),
    layoutOnly(iPhone('iPhone 17 Pro Max')),
    layoutOnly(duo('iPhone Duo closed', { width: 594, height: 368 }, { width: 382, height: 580 })),
    layoutOnly(duo('iPhone Duo open', { width: 951, height: 585 }, { width: 669, height: 867 })),
    {
      // The one phone that can be played on upright.
      ...duo('iPhone Duo open, upright', { width: 669, height: 867 }, { width: 669, height: 867 }),
      testMatch: /layout\.spec\.ts/,
    },
  ],
  // The production build, so the offline test is realistic. Never someone else's server, which
  // could be serving another branch.
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
