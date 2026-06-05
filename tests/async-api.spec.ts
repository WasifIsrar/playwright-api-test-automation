import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { generatePortalAsync, getStatus } from "../endpoints/PortalEndpoints";

const dataDir = path.resolve("customer-builds");
const zipFiles = fs
  .readdirSync(dataDir)
  .filter((file) => file.endsWith(".zip"));

const outputDir = path.resolve("output");

test.beforeAll(() => {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
});

test.describe.parallel("Upload and poll for zip files", () => {
  zipFiles.forEach((zipFile) => {
    const zipPath = path.join(dataDir, zipFile);

    test(`Upload and poll for ${zipFile}`, async ({ request }) => {
      test.setTimeout(0);

      const postResponse = await generatePortalAsync(request, zipPath);
      console.log(`POST /v2 status for ${zipFile}: ${postResponse.status()}`);

      const postData = await postResponse.json();
      console.log(`POST /v2 response for ${zipFile}:`, JSON.stringify(postData));

      if (postData.subscriptionError) {
        throw new Error(
          `Subscription error for ${zipFile}: ${JSON.stringify(postData.subscriptionError)}`
        );
      }

      expect(postResponse.ok()).toBeTruthy();

      const id = postData.id;
      expect(id).toBeTruthy();

      let binaryReceived = false;
      let failed = false;

      while (true) {
        const statusResponse = await getStatus(request, id);
        const statusCode = statusResponse.status();
        console.log(`GET /status HTTP ${statusCode} for ${zipFile}`);

        const contentType = statusResponse.headers()["content-type"] ?? "";

        if (!statusResponse.ok()) {
          if (
            contentType.includes("application/zip") ||
            contentType.includes("application/octet-stream")
          ) {
            const buffer = await statusResponse.body();
            const errorFile = `error-${id}-${zipFile}`;
            fs.writeFileSync(path.join(outputDir, errorFile), buffer);
            console.log(`Error zip saved: ${errorFile}`);
          }
          failed = true;
          break;
        }

        if (contentType.includes("application/json")) {
          const statusJson = await statusResponse.json();
          console.log(`Status JSON for ${zipFile}:`, JSON.stringify(statusJson));
          if (
            statusJson.status?.toLowerCase() === "failed" ||
            statusJson.status === "SubscriptionError"
          ) {
            failed = true;
            break;
          }
        } else if (
          contentType.includes("application/zip") ||
          contentType.includes("application/octet-stream")
        ) {
          binaryReceived = true;
          const buffer = await statusResponse.body();
          fs.writeFileSync(path.join(outputDir, `${id}-${zipFile}`), buffer);
          break;
        }

        await new Promise((res) => setTimeout(res, 5000));
      }

      expect(binaryReceived, `Portal generation failed for ${zipFile}`).toBeTruthy();
      expect(failed, `Portal generation failed for ${zipFile}`).toBeFalsy();
    });
  });
});
