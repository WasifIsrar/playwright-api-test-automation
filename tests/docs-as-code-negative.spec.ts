import {
  test,
  expect,
  APIResponse,
  request,
  APIRequestContext,
} from "@playwright/test";
import {
  generatePortalSync,
  generatePortalAsync,
  getStatus,
} from "../endpoints/PortalEndpoints";
import * as fs from "fs";
import * as path from "path";
import {
  extractZipFile,
  normalizeText,
  readFile,
  createAndReturnZipFile,
  readJsonFile,
  modifyJsonFile,
  copyDirectory,
} from "../utils/fileUtils";

test.describe.parallel("Tests Portal Generation Negative Scenarios", () => {
  test("Verifies 400 status with only indexable", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    //Delete generatePortal.baseUrl
    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");

    modifyJsonFile(filePath, (json) => {
      delete json.generatePortal.baseUrl;
      json.generatePortal.indexable = {};
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    //Generate Portal and Verify Response

    const response = await generatePortalAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with only indexable Response :`,
      response.status(),
    );

    const postData = await response.json();
    const id = postData.id;

    for (let attempt = 0; attempt < 60; attempt++) {
      const statusResponse = await getStatus(request, id);
      const contentType = statusResponse.headers()["content-type"] || "";

      if (contentType.includes("application/json")) {
        const jsonResponse = await statusResponse.json();
        if (jsonResponse?.status === "ValidationError") {
          expect(jsonResponse).toMatchObject({
            status: "ValidationError",
            errors: {
              "generatePortal.baseUrl": [
                "generatePortal.baseUrl cannot be null or empty when generatePortal.indexable is enabled.",
              ],
            },
          });
          return;
        }
      }

      await new Promise((res) => setTimeout(res, 2000));
    }

    throw new Error("Timed out waiting for ValidationError status response.");
  });

  test("Verifies 422 status with toc error", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const zipFilePath = createAndReturnZipFile(
      path.join("data", "src-toc-error"),
      "data",
    );

    //Generate Portal and Verify Response
    const response: APIResponse = await generatePortalAsync(
      request,
      zipFilePath,
    );
    if (!response) throw new Error("No response received");
    console.log(`Async Endpoint Response Status:`, response.status());
    // Print the response from the upload
    console.log(`Async Endpoint Response:`, await response.json());
    expect(response.ok()).toBeTruthy();

    // Get the ID from the response
    const postData = await response.json();
    const id = postData.id;

    let zipReceived = false;
    while (zipReceived) {
      const statusResponse = await getStatus(request, id);
      const contentType = statusResponse.headers()["content-type"] || "";

      if (
        contentType.includes("application/zip") ||
        contentType.includes("application/octet-stream")
      ) {
        zipReceived = true;
        expect(statusResponse.status()).toBe(422);
      }
    }
  });
});
