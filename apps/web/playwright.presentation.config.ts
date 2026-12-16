// SPDX-License-Identifier: Apache-2.0

// Settings for taking the new-user presentation's screenshots, which 'pnpm presentation:screens'
// runs against this copy's development server on fresh fictional data, as the UI tests are.

import { defineConfig } from "@playwright/test";
import uiTests from "./playwright.config.ts";

export default defineConfig({
  ...uiTests,
  projects: [
    { name: "accounts", testMatch: /\.setup\.ts$/, use: { trace: "off" } },
    {
      name: "presentation",
      dependencies: ["accounts"],
      testMatch: /\.screens\.ts$/,
      use: {
        // Small enough for its words to be read beside a slide's own.
        viewport: { width: 1080, height: 800 },
        colorScheme: "light",
        reducedMotion: "reduce",
      },
    },
  ],
});
