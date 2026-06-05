import { test, expect, request } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { generatePortalSync } from "../endpoints/PortalEndpoints";

// Find all .zip files in the 'data' directory
const dataDir = path.resolve("customer-builds");
const zipFiles = fs.readdirSync(dataDir).filter((file) => {
  const lower = file.toLowerCase();
  return lower.endsWith(".zip") && !lower.includes("payrix");
});

test.describe("Customer Portal Generation Sync", () => {
  // For each zip file, create a test
  zipFiles.forEach((zipFile) => {
    const zipPath = path.join(dataDir, zipFile);

    test(`Generate Portal for ${zipFile}`, async ({ request }) => {
      test.setTimeout(5 * 60 * 1000);

      const postResponse = await generatePortalSync(request, zipPath);
      console.log(
        `Generate with Sync Response Status for ${zipFile}:`,
        postResponse.status()
      );
      expect(postResponse.ok()).toBeTruthy();

      const contentType = postResponse.headers()["content-type"] || "";
      expect(
        contentType.includes("application/zip") ||
          contentType.includes("application/octet-stream"),
        "Zip File Received?"
      ).toBeTruthy();
    });
  });
});
