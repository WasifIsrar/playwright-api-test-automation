import {
  test,
  expect,
  APIResponse,
  request,
  APIRequestContext,
} from "@playwright/test";
import { generatePortalAsync, getStatus } from "../endpoints/PortalEndpoints";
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
  parsePortalConfig,
} from "../utils/fileUtils";
import * as cheerio from "cheerio";

test.describe.parallel("Tests Portal Generation Scenarios", () => {
  test("Verifies Portal Generation with LLMs", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const response = await generatePortalWithAsync(request, "data/llms.zip");
    if (!response) throw new Error("No response received");
    console.log(`Portal Generation with LLMs Response :`, response.status());
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    //Match LLms.txt
    const llmsFilePath = path.join(directoryPath, "llms.txt");
    let actualContent = readFile(llmsFilePath);

    let baselineFilePath = path.resolve(
      __dirname,
      "..",
      "snapshots",
      "llms.txt",
    );
    let expectedContent = readFile(baselineFilePath);

    expect(normalizeText(actualContent)).toBe(normalizeText(expectedContent));

    //Match LLms-full.txt
    const llmsFullFilePath = path.join(directoryPath, "llms-full.txt");
    actualContent = readFile(llmsFullFilePath);

    baselineFilePath = path.resolve(
      __dirname,
      "..",
      "snapshots",
      "llms-full.txt",
    );
    expectedContent = readFile(baselineFilePath);

    expect(normalizeText(actualContent)).toBe(normalizeText(expectedContent));
  });

  test("Verifies Portal Generation with Custom Components and LLMs", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const response = await generatePortalWithAsync(
      request,
      "data/customLlms.zip",
    );
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with LLMs+Custom Components Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();

    const directoryPath = extractZipFile(buffer, tempDir);

    //Match LLms-full.txt
    const llmsFilePath = path.join(directoryPath, "llms-full.txt");
    let actualContent = readFile(llmsFilePath);

    let baselineFilePath = path.resolve(
      __dirname,
      "..",
      "snapshots",
      "llms-full-custom.txt",
    );
    let expectedContent = readFile(baselineFilePath);

    expect(normalizeText(actualContent)).toBe(normalizeText(expectedContent));
  });

  test("Verifies Portal Output with generatePortal.baseUrl and ./ portalSettings.baseUrl", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));
    const zipFilePath = createAndReturnZipFile("data/src", tempDir);

    //Generate Portal and Verify Response
    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with generatePortal.baseUrl Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    //Extract Zip File
    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    // Check baseUrl in portal.js
    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    expect(getBaseUrlFromPortalJs(portalFilePath), "baseUrl should be").toBe(
      "http://localhost:3000/",
    );

    // Check static URLs in index.html
    const indexFilePath = path.join(directoryPath, "index.html");
    const incorrectStaticUrls = findIncorrectStaticUrls(
      indexFilePath,
      "http://localhost:3000/",
    );
    expect(
      incorrectStaticUrls.length,
      "Urls in index file should be correct",
    ).toBe(0);

    //Check useLegacyApiPlayground is false
  });

  test("Verifies Portal Output with generatePortal.baseUrl,indexable,llms", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    //Modify APIMATIC-BUILD.json
    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.indexable = {};
      json.generatePortal.llmsContextGeneration = {};
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    //Generate Portal and Verify Response

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with generatePortal.baseUrl,indexable,llms Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    //Extract Zip File
    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    // Check baseUrl in portal.js
    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    expect(getBaseUrlFromPortalJs(portalFilePath), "baseUrl should be").toBe(
      "http://localhost:3000",
    );

    // Check static URLs in http/events.html
    const indexFilePath = path.join(directoryPath, "http/events.html");
    const incorrectStaticUrls = findIncorrectStaticUrls(
      indexFilePath,
      "http://localhost:3000",
    );
    expect(
      incorrectStaticUrls.length,
      "Urls in index file should be correct",
    ).toBe(0);

    //Check Url in sitemap.xml
    const sitemapFilePath = path.join(directoryPath, "sitemap.xml");
    expect(
      getUrlFromSitemap(sitemapFilePath),
      "Urls in Sitemap should be correct",
    ).toContain("http://localhost:3000");
  });

  test("Verifies Non-Indexable Portal Output with relative generatePortal.baseUrl", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    //Modify APIMATIC-BUILD.json
    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.baseUrl = "http://localhost:3000/serversdk";
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    //Generate Portal and Verify Response
    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with generatePortal.baseUrl Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    //Extract Zip File
    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    // Check baseUrl in portal.js
    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    expect(getBaseUrlFromPortalJs(portalFilePath), "baseUrl should be").toBe(
      "http://localhost:3000/serversdk/",
    );

    // Check baseRoute in portal.js
    const baseRoute = getBaseRouteFromPortalJs(portalFilePath);
    expect(
      baseRoute,
      "baseRoute should NOT be present in portal.js",
    ).toBeUndefined();

    // Check static URLs in index.html
    const indexFilePath = path.join(directoryPath, "index.html");
    const incorrectStaticUrls = findIncorrectStaticUrls(
      indexFilePath,
      "http://localhost:3000/serversdk/",
    );
    expect(
      incorrectStaticUrls.length,
      "Urls in index.html should be correct",
    ).toBe(0);
  });

  test("Verifies Indexable Portal Output with relative generatePortal.baseUrl", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    //Modify APIMATIC-BUILD.json
    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.baseUrl = "http://localhost:3000/serversdk";
      json.generatePortal.indexable = {};
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    //Generate Portal and Verify Response
    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with generatePortal.baseUrl Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    //Extract Zip File
    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    // Check baseUrl in portal.js
    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    expect(getBaseUrlFromPortalJs(portalFilePath), "Base Url Should be").toBe(
      "http://localhost:3000/serversdk",
    );

    // Check baseRoute in portal.js
    const baseRoute = getBaseRouteFromPortalJs(portalFilePath);
    expect(baseRoute, "baseRoute should be").toBe("/serversdk/");

    // Check static URLs in index.html
    const indexFilePath = path.join(directoryPath, "index.html");
    const incorrectStaticUrls = findIncorrectStaticUrls(
      indexFilePath,
      "http://localhost:3000/serversdk/",
    );
    expect(incorrectStaticUrls.length, "Urls in Index should be correct").toBe(
      0,
    );
  });
  test("Verifies useLegacyApiPlayground is true in portal.js when set to true", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.portalSettings.useLegacyApiPlayground = true;
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with useLegacyApiPlayground=true Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    const config = parsePortalConfig(portalFilePath);

    expect(
      config.useLegacyApiPlayground,
      "useLegacyApiPlayground should be true",
    ).toBe(true);
  });

  test("Verifies useLegacyApiPlayground is false in portal.js when set to false", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.portalSettings.useLegacyApiPlayground = false;
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with useLegacyApiPlayground=false Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    const config = parsePortalConfig(portalFilePath);

    expect(
      config.useLegacyApiPlayground,
      "useLegacyApiPlayground should be false",
    ).toBe(false);
  });

  test("Verifies focusAuthSectionOnUnauthorizedError is true in portal.js when set to true", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.portalSettings.focusAuthSectionOnUnauthorizedError = true;
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with focusAuthSectionOnUnauthorizedError=true Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    const config = parsePortalConfig(portalFilePath);

    expect(
      config.focusAuthSectionOnUnauthorizedError,
      "focusAuthSectionOnUnauthorizedError should be true",
    ).toBe(true);
  });

  test("Verifies focusAuthSectionOnUnauthorizedError is false in portal.js when set to false", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
    modifyJsonFile(filePath, (json) => {
      json.generatePortal.portalSettings.focusAuthSectionOnUnauthorizedError = false;
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with focusAuthSectionOnUnauthorizedError=false Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    const config = parsePortalConfig(portalFilePath);

    expect(
      config.focusAuthSectionOnUnauthorizedError,
      "focusAuthSectionOnUnauthorizedError should be false",
    ).toBe(false);
  });

  test("Verifies Default Portal.js values on Portal Generation", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    //Create Temp Directory
    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    copyDirectory("data/src", path.join(tempDir, "src"));

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    //Generate Portal and Verify Response
    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    console.log(
      `Portal Generation with generatePortal.baseUrl Response :`,
      response.status(),
    );
    expect(response.ok()).toBeTruthy();

    //Extract Zip File
    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const portalFilePath = path.join(directoryPath, "static/js/portal.js");
    const config = parsePortalConfig(portalFilePath);

    // Check useLegacyApiPlayground
    expect(config.useLegacyApiPlayground).toBe(false);

    // Check focusAuth
    expect(config.focusAuthSectionOnUnauthorizedError).toBe(true);
  });

  test("Verifies Slug value on Onboarding Guides nav item", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const zipFilePath = createAndReturnZipFile("data/src", tempDir);

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const docsFilePath = path.join(
      directoryPath,
      "static/docs/swagger-petstore---openapi-3.0-HTTP_CURL_V1.json",
    );
    const json = readJsonFile(docsFilePath);

    const onboardingGuides = json.NavItems?.find(
      (item: any) => item.Text === "Onboarding Guides",
    );
    expect(
      onboardingGuides,
      "Onboarding Guides nav item should exist",
    ).toBeDefined();
    expect(
      onboardingGuides?.Slug,
      "Onboarding Guides Slug should be 'guide'",
    ).toBe("guide");

    const overview = onboardingGuides?.SubItems?.find(
      (item: any) => item.Text === "Overview",
    );
    expect(overview, "Overview sub-item should exist").toBeDefined();
    expect(overview?.Slug, "Overview Slug should be 'over'").toBe("over");

    const gettingStarted = json.NavItems?.find(
      (item: any) => item.Text === "Getting Started",
    );
    const sdkQuickstart = gettingStarted?.SubItems?.find(
      (item: any) => item.Text === "SDK Quickstart",
    );
    expect(sdkQuickstart, "SDK Quickstart sub-item should exist").toBeDefined();
    expect(sdkQuickstart?.Slug, "SDK Quickstart Slug should be 'sdk'").toBe(
      "sdk",
    );
  });
});

test("Verifies Portal with ./ portalSettings.baseUrl", async ({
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
    return json;
  });

  const zipFilePath = createAndReturnZipFile(
    path.join(tempDir, "src"),
    tempDir,
  );

  //Generate Portal and Verify Response
  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with generatePortal.baseUrl Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  //Extract Zip File
  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  // Check baseUrl in portal.js
  const portalFilePath = path.join(directoryPath, "static/js/portal.js");
  expect(getBaseUrlFromPortalJs(portalFilePath), "Base Url Should be").toBe(
    "./",
  );

  // Check static URLs in index.html
  const indexFilePath = path.join(directoryPath, "index.html");
  const incorrectStaticUrls = findIncorrectStaticUrls(indexFilePath, "./");
  expect(
    incorrectStaticUrls.length,
    "Urls in index.html should be correct",
  ).toBe(0);
});

test("Verifies Portal with only generatePortal.baseUrl", async ({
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
    delete json.generatePortal.portalSettings.baseUrl;
    return json;
  });

  const zipFilePath = createAndReturnZipFile(
    path.join(tempDir, "src"),
    tempDir,
  );

  //Generate Portal and Verify Response
  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with generatePortal.baseUrl Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  //Extract Zip File
  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  // Check baseUrl in portal.js
  const portalFilePath = path.join(directoryPath, "static/js/portal.js");
  expect(getBaseUrlFromPortalJs(portalFilePath), "Base Url Should be").toBe(
    "http://localhost:3000",
  );

  // Check static URLs in index.html
  const indexFilePath = path.join(directoryPath, "index.html");
  const incorrectStaticUrls = findIncorrectStaticUrls(
    indexFilePath,
    "http://localhost:3000",
  );
  expect(
    incorrectStaticUrls.length,
    "Urls in index.html should be correct",
  ).toBe(0);
});

test("Verifies AdditionalConfig not present", async ({ request }, testInfo) => {
  test.setTimeout(0);

  //Create Temp Directory
  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  copyDirectory("data/src", path.join(tempDir, "src"));

  const zipFilePath = createAndReturnZipFile(
    path.join(tempDir, "src"),
    tempDir,
  );

  //Generate Portal and Verify Response
  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with no additional Config Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  //Extract Zip File
  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  const docsFilePath = path.join(
    directoryPath,
    "static/docs/swagger-petstore---openapi-3.0-HTTP_CURL_V1.json",
  );

  const json = readJsonFile(docsFilePath);
  expect(
    json.DataModel?.additionalConfig,
    "AdditionalConfig should NOT be present in dataModel",
  ).toBeUndefined();
  expect(
    json.DataModelSchema?.properties?.additionalConfig,
    "AdditionalConfig should NOT be present in dataModelSchema",
  ).toBeUndefined();
});

test("Verifies AdditionalConfig present in docs", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  //Create Temp Directory
  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  copyDirectory("data/src", path.join(tempDir, "src"));

  //Modify Meta file to include allowSkippingSSL property
  const filePath = path.join(tempDir, "src/spec/APIMATIC-META.json");

  modifyJsonFile(filePath, (json) => {
    json.CodeGenSettings.AllowSkippingSSLCertVerification = true;
    return json;
  });

  const zipFilePath = createAndReturnZipFile(
    path.join(tempDir, "src"),
    tempDir,
  );

  //Generate Portal and Verify Response
  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with additional Config Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  //Extract Zip File
  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  const docsFilePath = path.join(
    directoryPath,
    "static/docs/swagger-petstore---openapi-3.0-HTTP_CURL_V1.json",
  );

  const json = readJsonFile(docsFilePath);
  expect(
    json.DataModel?.additionalConfig.skipSslCertVerification,
    "SkipSSLCertVerification value is false",
  ).toBe(false);
});

test("Verifies disableTryItOutForEnvironments in ServerConfiguration", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const zipFilePath = createAndReturnZipFile("data/server-config", tempDir);

  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with server-config Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  const docsDir = path.join(directoryPath, "static/docs");
  const docsFiles = fs
    .readdirSync(docsDir)
    .filter((f) => f.endsWith("HTTP_CURL_V1.json"));

  const json = readJsonFile(path.join(docsDir, docsFiles[0]));

  expect(
    json.ServerConfiguration?.disableTryItOutForEnvironments,
    "disableTryItOutForEnvironments should be ['production']",
  ).toEqual(["production"]);
});

test("Verifies disableTryItOutForEnvironments with multiple environments in ServerConfiguration", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  copyDirectory("data/server-config", path.join(tempDir, "src"));

  const metaFilePath = path.join(tempDir, "src/spec/APIMATIC-META.json");
  modifyJsonFile(metaFilePath, (json) => {
    json.ServerConfiguration.Environments.push({
      Name: "sandbox",
      DisableTryItOut: true,
      Servers: [
        {
          Name: "api",
          Url: "https://{tenant}.p.newstore.net",
        },
        {
          Name: "access token server",
          Url: "https://id.p.newstore.net/auth/realms/{tenant}/protocol/openid-connect",
        },
      ],
    });
    return json;
  });

  const zipFilePath = createAndReturnZipFile(
    path.join(tempDir, "src"),
    tempDir,
  );

  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with server-config (multi-env) Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  const docsDir = path.join(directoryPath, "static/docs");
  const docsFiles = fs
    .readdirSync(docsDir)
    .filter((f) => f.endsWith("HTTP_CURL_V1.json"));
  expect(docsFiles.length, "Expected one HTTP_CURL_V1 docs file").toBe(1);

  const json = readJsonFile(path.join(docsDir, docsFiles[0]));

  expect(
    json.ServerConfiguration?.disableTryItOutForEnvironments,
    "disableTryItOutForEnvironments should be ['production', 'sandbox']",
  ).toEqual(["production", "sandbox"]);
});

test("Verifies disableTryItOutForEnvironments in ServerConfiguration for Server Config in Spec", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const zipFilePath = createAndReturnZipFile("data/x-server-config", tempDir);

  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with server-config Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  const docsDir = path.join(directoryPath, "static/docs");
  const docsFiles = fs
    .readdirSync(docsDir)
    .filter((f) => f.endsWith("HTTP_CURL_V1.json"));

  const json = readJsonFile(path.join(docsDir, docsFiles[0]));

  expect(
    json.ServerConfiguration?.disableTryItOutForEnvironments,
    "disableTryItOutForEnvironments should be ['production']",
  ).toEqual(["production"]);
});

test("Verifies Portal Generation with aiConfiguration for all languages/IDEs and apiCopilotConfig", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  copyDirectory("data/src", path.join(tempDir, "src"));

  const filePath = path.join(tempDir, "src/APIMATIC-BUILD.json");
  modifyJsonFile(filePath, (json) => {
    const aiIntegration = {
      cursor: { isEnabled: true },
      claudeCode: { isEnabled: true },
      vscode: { isEnabled: true },
    };

    json.generatePortal.languageConfig = {
      http: {},
      csharp: {
        packageRepository: "NuGet",
        packageSettings: { PackageName: "my-csharp-sdk", Version: "1.0.0" },
      },
      java: {
        packageRepository: "Maven",
        packageSettings: {
          GroupId: "com.example",
          PackageName: "my-java-sdk",
          Version: "1.0.0",
        },
      },
      php: {
        packageRepository: "Packagist",
        packageSettings: {
          VendorName: "example",
          PackageName: "my-php-sdk",
          Version: "1.0.0",
        },
      },
      python: {
        packageRepository: "PyPI",
        packageSettings: { PackageName: "my-python-sdk", Version: "1.0.0" },
      },
      ruby: {
        packageRepository: "RubyGems",
        packageSettings: { PackageName: "my-ruby-sdk", Version: "1.0.0" },
      },
      typescript: {
        packageRepository: "Npm",
        packageSettings: { PackageName: "my-ts-sdk", Version: "1.0.0" },
      },
    };

    json.generatePortal.portalSettings.languageSettings = {
      http_curl_v1: {},
      cs_net_standard_lib: { aiIntegration },
      java_eclipse_jre_lib: { aiIntegration },
      php_generic_lib_v2: { aiIntegration },
      python_generic_lib: { aiIntegration },
      ruby_generic_lib: { aiIntegration },
      ts_generic_lib: { aiIntegration },
    };

    json.apiCopilotConfig = {
      isEnabled: true,
      key: process.env.copilotKey,
      welcomeMessage:
        "Hi there! I'm your API Integration Assistant, here to help you learn and integrate with this API.",
    };

    return json;
  });

  const zipFilePath = createAndReturnZipFile(
    path.join(tempDir, "src"),
    tempDir,
  );

  const response = await generatePortalWithAsync(request, zipFilePath);
  if (!response) throw new Error("No response received");
  console.log(
    `Portal Generation with aiConfiguration Response :`,
    response.status(),
  );
  expect(response.ok()).toBeTruthy();

  const buffer = await response.body();
  const directoryPath = extractZipFile(buffer, tempDir);

  const portalFilePath = path.join(directoryPath, "static/js/portal.js");
  const config = parsePortalConfig(portalFilePath);

  const languageSettings = config.languageSettings as Record<string, any>;
  const aiLanguages = [
    "cs_net_standard_lib",
    "java_eclipse_jre_lib",
    "php_generic_lib_v2",
    "python_generic_lib",
    "ruby_generic_lib",
    "ts_generic_lib",
  ];

  for (const lang of aiLanguages) {
    const ai = languageSettings?.[lang]?.aiIntegration;

    expect(
      ai?.cursor?.title,
      `cursor title should be present for ${lang}`,
    ).toBeTruthy();
    expect(
      ai?.cursor?.link,
      `cursor link should start with cursor:// for ${lang}`,
    ).toMatch(/^cursor:\/\//);

    expect(
      ai?.claudeCode?.title,
      `claudeCode title should be present for ${lang}`,
    ).toBeTruthy();
    expect(
      ai?.claudeCode?.command,
      `claudeCode command should start with 'claude mcp add' for ${lang}`,
    ).toMatch(/^claude mcp add/);

    expect(
      ai?.vscode?.title,
      `vscode title should be present for ${lang}`,
    ).toBeTruthy();
    expect(
      ai?.vscode?.link,
      `vscode link should start with vscode:mcp/install for ${lang}`,
    ).toMatch(/^vscode:mcp\/install/);
  }
});

test("Verifies API Endpoints nav group children for Pet, Store, and User", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const zipPath = createAndReturnZipFile("data/group/src", tempDir);
  const response = await generatePortalWithAsync(request, zipPath);
  if (!response) throw new Error("No response received");
  expect(response.ok()).toBeTruthy();

  const buffer = await response.body();
  const extractedDir = extractZipFile(buffer, tempDir);

  const docsDir = path.join(extractedDir, "static", "docs");
  const docsFiles = fs.readdirSync(docsDir);
  const curlDocFile = docsFiles.find((f) => f.endsWith("HTTP_CURL_V1.json"));
  if (!curlDocFile)
    throw new Error("HTTP_CURL_V1.json not found in static/docs");

  const docJson = readJsonFile(path.join(docsDir, curlDocFile));

  const apiEndpointsItem = docJson.NavItems.find(
    (item: any) => item.Text === "API Endpoints",
  );
  expect(apiEndpointsItem, "API Endpoints nav item not found").toBeTruthy();

  function getChildNames(routeKey: string, displayName: string): string[] {
    const routeGroup = apiEndpointsItem.SubItems.find(
      (item: any) => item.Text === routeKey,
    );
    expect(
      routeGroup,
      `${routeKey} route group not found in API Endpoints`,
    ).toBeTruthy();
    const displayGroup = routeGroup.SubItems.find(
      (item: any) => item.Text === displayName,
    );
    expect(
      displayGroup,
      `${displayName} group not found under ${routeKey}`,
    ).toBeTruthy();
    return displayGroup.SubItems.map((item: any) => item.Text);
  }

  expect(getChildNames("pet", "Pet")).toEqual([
    "Overview",
    "Update Pet",
    "Add Pet",
    "Find Pets by Status",
    "Find Pets by Tags",
    "Get Pet by Id",
    "Update Pet with Form",
    "Delete Pet",
    "Upload File",
  ]);

  expect(getChildNames("store", "Store")).toEqual([
    "Overview",
    "Get Inventory",
    "Place Order",
    "Get Order by Id",
    "Delete Order",
  ]);

  expect(getChildNames("user", "User")).toEqual([
    "Overview",
    "Create User",
    "Create Users with List Input",
    "Login User",
    "Logout User",
    "Get User by Name",
    "Update User",
    "Delete User",
  ]);
});

test("Verifies Events nav group children for Callbacks and Webhooks (whcb build)", async ({
  request,
}, testInfo) => {
  test.setTimeout(0);

  const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const zipPath = createAndReturnZipFile("data/group/whcb/src", tempDir);
  const response = await generatePortalWithAsync(request, zipPath);
  if (!response) throw new Error("No response received");
  expect(response.ok()).toBeTruthy();

  const buffer = await response.body();
  const extractedDir = extractZipFile(buffer, tempDir);

  const docsDir = path.join(extractedDir, "static", "docs");
  const docsFiles = fs.readdirSync(docsDir);
  const curlDocFile = docsFiles.find((f) => f.endsWith("HTTP_CURL_V1.json"));
  if (!curlDocFile)
    throw new Error("HTTP_CURL_V1.json not found in static/docs");

  const docJson = readJsonFile(path.join(docsDir, curlDocFile));

  const eventsItem = docJson.NavItems.find(
    (item: any) => item.Text === "Events",
  );
  expect(eventsItem, "Events nav item not found").toBeTruthy();

  function getGroupChildren(groupName: string): string[] {
    const group = eventsItem.SubItems.find(
      (item: any) => item.Text === groupName,
    );
    expect(group, `${groupName} not found under Events`).toBeTruthy();
    return group.SubItems.map((item: any) => item.Text);
  }

  function getSubGroupChildren(
    groupName: string,
    subGroupName: string,
  ): string[] {
    const group = eventsItem.SubItems.find(
      (item: any) => item.Text === groupName,
    );
    expect(group, `${groupName} not found under Events`).toBeTruthy();
    const subGroup = group.SubItems.find(
      (item: any) => item.Text === subGroupName,
    );
    expect(
      subGroup,
      `${subGroupName} not found under ${groupName}`,
    ).toBeTruthy();
    return subGroup.SubItems.map((item: any) => item.Text);
  }

  // Events → Callbacks
  expect(getGroupChildren("Callbacks")).toEqual(["CallbacksA"]);

  // Events → Webhooks (top-level children)
  expect(getGroupChildren("Webhooks")).toEqual([
    "Webhooks",
    "WebhooksA",
    "WebhooksB",
    "WebhooksC",
    "WebhooksNoVerification",
  ]);

  // Events → Webhooks → Webhooks
  expect(getSubGroupChildren("Webhooks", "Webhooks")).toEqual([
    "Overview",
    "Order Created",
    "Order Updated",
    "Payment Completed",
    "Primitive Collection Event",
  ]);

  // Events → Webhooks → WebhooksA
  expect(getSubGroupChildren("Webhooks", "WebhooksA")).toEqual([
    "Overview",
    "Payment Status Updated",
    "Payment Status Created",
  ]);

  // Events → Webhooks → WebhooksB
  expect(getSubGroupChildren("Webhooks", "WebhooksB")).toEqual([
    "Overview",
    "User Notification Event",
    "System Notification Event",
    "Inventory Change Event",
  ]);

  // Events → Webhooks → WebhooksC
  expect(getSubGroupChildren("Webhooks", "WebhooksC")).toEqual([
    "Overview",
    "String Event",
    "Int Event",
    "Number List Event",
    "String Map Event",
  ]);

  // Events → Webhooks → WebhooksNoVerification
  expect(getSubGroupChildren("Webhooks", "WebhooksNoVerification")).toEqual([
    "Overview",
    "Audit Log Event",
    "Root Level Primitive One of Event",
  ]);
});

function getBaseUrlFromPortalJs(portalFilePath: string): string {
  const content = readFile(portalFilePath);
  const match = content.match(/baseUrl"\s*:\s*"([^"]+)"/);
  if (!match) throw new Error(`baseUrl not found in portal.js`);
  return match[1];
}

function getUrlFromSitemap(sitemapFilePath: string): string {
  const content = readFile(sitemapFilePath);
  const match = content.match(/<loc>([^<]+)<\/loc>/);
  if (!match) throw new Error(`No <loc> tag found in sitemap`);
  return match[1];
}

function getBaseRouteFromPortalJs(portalFilePath: string) {
  const content = readFile(portalFilePath);
  const match = content.match(/baseRoute"\s*:\s*"([^"]+)"/);
  return match ? match[1] : undefined;
}

function getAllFilesRecursive(dir: string, baseDir: string = dir): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getAllFilesRecursive(fullPath, baseDir));
    } else if (entry.isFile()) {
      files.push(path.relative(baseDir, fullPath));
    }
  }

  return files;
}

function findIncorrectStaticUrls(
  htmlFilePath: string,
  baseUrl: string,
): string[] {
  const content = readFile(htmlFilePath);
  const $ = cheerio.load(content);
  const incorrect: string[] = [];
  $("[src], [href]").each((_, el) => {
    const url = $(el).attr("src") || $(el).attr("href");
    if (url?.includes("https://dxjs")) return;
    if (url?.includes("/static/") && !url.startsWith(baseUrl)) {
      incorrect.push(url);
    }
  });
  return incorrect;
}

async function generatePortalWithAsync(
  request: APIRequestContext,
  filePath: string,
): Promise<APIResponse | undefined> {
  // Upload the zip file to the API
  const postResponse = await generatePortalAsync(request, filePath);
  console.log(
    `POST Response Status for ${filePath}:`,
    await postResponse.status,
  );
  // Print the response from the upload
  console.log(`POST Response for ${filePath}:`, await postResponse.json());
  expect(postResponse.ok()).toBeTruthy();

  // Get the ID from the response
  const postData = await postResponse.json();
  const id = postData.id;
  expect(id).toBeTruthy();

  // Poll the API until we get a binary response or a failure
  let binaryReceived = false;
  let failed = false;
  while (true) {
    // Check the status of the uploaded file
    const statusResponse = await getStatus(request, id);

    // If the response is not OK, mark as failed and stop polling
    if (!statusResponse.ok()) {
      console.error(`Generation failed. HTTP ${statusResponse.status()}`);
      console.error(`Body: ${await statusResponse.text()}`);
      failed = true;
      break;
    }

    // Check if the response is JSON and contains a failure status
    const contentType = statusResponse.headers()["content-type"];
    if (contentType && contentType.includes("application/json")) {
      const statusJson = await statusResponse.json();
      if (
        statusJson.status &&
        typeof statusJson.status === "string" &&
        ["failed", "validationerror"].includes(statusJson.status.toLowerCase())
      ) {
        console.error(`Generation status: ${statusJson.status}`);
        console.error(`Details: ${JSON.stringify(statusJson)}`);
        failed = true;
        break;
      }
    }
    if (
      contentType &&
      (contentType.includes("application/zip") ||
        contentType.includes("application/octet-stream"))
    ) {
      // Save the binary file
      binaryReceived = true;
      return statusResponse;
    }

    // Wait 2 seconds before polling again
    await new Promise((res) => setTimeout(res, 2000));
  }
}
