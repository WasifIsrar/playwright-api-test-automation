import { defineConfig } from "@playwright/test";
import dotenv from "dotenv";

// Load .env file only if it exists (for local development)
try {
  dotenv.config();
} catch (e) {
  // Ignore if .env doesn't exist (in CI environments)
}

export default defineConfig({
  testDir: "tests",
  reporter: "html",

  use: {
    // Dynamically set baseURL based on ENVIRONMENT variable
    baseURL: `${process.env.url}`,
    extraHTTPHeaders: {
      Authorization: `X-Auth-Key ${process.env.apiKey}`,
    },
  },

  projects: [
    {
      name: "docs-as-code",
      testMatch: ["docs-as-code.spec.ts", "ai-assist-menu.spec.ts"],
    },
    {
      name: "api",
      testMatch: [
        "async-api.spec.ts",
        "sync-customer.spec.ts",
        "portal-snapshot.spec.ts",
        "validation.spec.ts",
        "chatbot.spec.ts",
        "docs-as-code-negative.spec.ts",
      ],
    },
  ],
});
