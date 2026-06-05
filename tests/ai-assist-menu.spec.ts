import { test, expect, APIRequestContext, APIResponse } from "@playwright/test";
import { generatePortalAsync, getStatus } from "../endpoints/PortalEndpoints";
import * as fs from "fs";
import * as path from "path";
import {
  createAndReturnZipFile,
  copyDirectory,
  modifyJsonFile,
  extractZipFile,
  parsePortalConfig,
} from "../utils/fileUtils";

const ALL_TOOL_KEYS = [
  "chatgpt",
  "claude",
  "perplexity",
  "grok",
  "googleAiStudio",
];

test.describe.parallel("AI Assist Menu - Config Combinators", () => {
  test("no tools specified - all tools default to true", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = { enable: true };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable, "enable should be true").toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(
        aiAssistMenu?.tools?.[tool],
        `tools.${tool} should default to true`,
      ).toBe(true);
    }

    expect(
      aiAssistMenu?.showCopyPage,
      "showCopyPage should default to true",
    ).toBe(true);
    expect(
      aiAssistMenu?.showViewAsMarkdown,
      "showViewAsMarkdown should default to true",
    ).toBe(true);
  });

  test("all tools explicitly set to true", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {
          chatgpt: true,
          claude: true,
          perplexity: true,
          grok: true,
          googleAiStudio: true,
        },
        showCopyPage: true,
        showViewAsMarkdown: true,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(aiAssistMenu?.tools?.[tool], `tools.${tool} should be true`).toBe(
        true,
      );
    }

    expect(aiAssistMenu?.showCopyPage).toBe(true);
    expect(aiAssistMenu?.showViewAsMarkdown).toBe(true);
  });

  test("one tool hidden", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: { claude: false },
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);
    expect(aiAssistMenu?.tools?.claude, "claude should be false").toBe(false);

    for (const tool of ALL_TOOL_KEYS.filter((t) => t !== "claude")) {
      expect(aiAssistMenu?.tools?.[tool], `tools.${tool} should be true`).toBe(
        true,
      );
    }
  });

  test("AI tools only", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        showCopyPage: false,
        showViewAsMarkdown: false,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(aiAssistMenu?.tools?.[tool], `tools.${tool} should be true`).toBe(
        true,
      );
    }

    expect(aiAssistMenu?.showCopyPage, "showCopyPage should be false").toBe(
      false,
    );
    expect(
      aiAssistMenu?.showViewAsMarkdown,
      "showViewAsMarkdown should be false",
    ).toBe(false);
  });

  test("all tools false and copy page only", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {
          chatgpt: false,
          claude: false,
          perplexity: false,
          grok: false,
          googleAiStudio: false,
        },
        showCopyPage: true,
        showViewAsMarkdown: false,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(aiAssistMenu?.tools?.[tool], `tools.${tool} should be false`).toBe(
        false,
      );
    }

    expect(aiAssistMenu?.showCopyPage, "showCopyPage should be true").toBe(
      true,
    );
    expect(
      aiAssistMenu?.showViewAsMarkdown,
      "showViewAsMarkdown should be false",
    ).toBe(false);
  });

  test("all tools false view as markdown only", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {
          chatgpt: false,
          claude: false,
          perplexity: false,
          grok: false,
          googleAiStudio: false,
        },
        showCopyPage: false,
        showViewAsMarkdown: true,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(aiAssistMenu?.tools?.[tool], `tools.${tool} should be false`).toBe(
        false,
      );
    }

    expect(aiAssistMenu?.showCopyPage, "showCopyPage should be false").toBe(
      false,
    );
    expect(
      aiAssistMenu?.showViewAsMarkdown,
      "showViewAsMarkdown should be true",
    ).toBe(true);
  });

  test("aiAssistMenu is disabled", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = { enable: false };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(
      aiAssistMenu?.enable,
      "aiAssistMenu.enable should be false",
    ).toBeFalsy();
  });

  test("empty tools object all tools default to true", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {},
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(
        aiAssistMenu?.tools?.[tool],
        `tools.${tool} should default to true when tools is empty object`,
      ).toBe(true);
    }
  });

  test("showCopyPage true with at least one tool mentioned", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: { chatgpt: true },
        showCopyPage: true,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);
    expect(aiAssistMenu?.tools?.chatgpt, "chatgpt should be true").toBe(true);
    expect(aiAssistMenu?.showCopyPage, "showCopyPage should be true").toBe(
      true,
    );
  });

  test("aiAssistMenu enabled with llmsContextGeneration", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = { enable: true };
      json.generatePortal.llmsContextGeneration = {};
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable, "aiAssistMenu should be enabled").toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms.txt")),
      "llms.txt should be present",
    ).toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms-full.txt")),
      "llms-full.txt should be present",
    ).toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms-pages")),
      "llms-pages directory should be present",
    ).toBe(true);
  });

  test("Initial Platform set to a language without LLmsContextGeneration", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.initialPlatform = "python_generic_lib";
      json.generatePortal.portalSettings.languageSettings = {
        http_curl_v1: { disableSdkDownload: true },
        cs_net_standard_lib: { disableSdkDownload: false },
        java_eclipse_jre_lib: { disableSdkDownload: false },
        php_generic_lib_v2: { disableSdkDownload: false },
        python_generic_lib: { disableSdkDownload: false },
        ruby_generic_lib: { disableSdkDownload: false },
        ts_generic_lib: { disableSdkDownload: false },
        go_generic_lib: { disableSdkDownload: false },
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );

    expect(
      config.initialPlatform,
      "initialPlatform should be python_generic_lib",
    ).toBe("python_generic_lib");

    expect(
      fs.existsSync(path.join(directoryPath, "llms.txt")),
      "llms.txt should NOT be present",
    ).toBe(false);

    const llmsPagesDir1 = path.join(directoryPath, "llms-pages");
    const expectedLangDirs = [
      "go",
      "http",
      "java",
      "net-standard-library",
      "php",
      "python",
      "ruby",
      "typescript",
    ];
    for (const lang of expectedLangDirs) {
      expect(
        fs.existsSync(path.join(llmsPagesDir1, lang)),
        `llms-pages/${lang} directory should be present`,
      ).toBe(true);
    }
  });

  test("Initial Platform set to a language with LLmsContextGeneration", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.llmsContextGeneration = {};
      json.generatePortal.portalSettings.initialPlatform = "python_generic_lib";
      json.generatePortal.portalSettings.languageSettings = {
        http_curl_v1: { disableSdkDownload: true },
        cs_net_standard_lib: { disableSdkDownload: false },
        java_eclipse_jre_lib: { disableSdkDownload: false },
        php_generic_lib_v2: { disableSdkDownload: false },
        python_generic_lib: { disableSdkDownload: false },
        ruby_generic_lib: { disableSdkDownload: false },
        ts_generic_lib: { disableSdkDownload: false },
        go_generic_lib: { disableSdkDownload: false },
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );

    expect(
      config.initialPlatform,
      "initialPlatform should be python_generic_lib",
    ).toBe("python_generic_lib");

    expect(
      fs.existsSync(path.join(directoryPath, "llms.txt")),
      "llms.txt should be present",
    ).toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms-full.txt")),
      "llms-full.txt should be present",
    ).toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms-pages")),
      "llms-pages directory should be present",
    ).toBe(true);

    const llmsPagesDir2 = path.join(directoryPath, "llms-pages");
    for (const lang of [
      "go",
      "http",
      "java",
      "net-standard-library",
      "php",
      "python",
      "ruby",
      "typescript",
    ]) {
      expect(
        fs.existsSync(path.join(llmsPagesDir2, lang)),
        `llms-pages/${lang} directory should be present`,
      ).toBe(true);
    }
  });

  test("AIAssistMenuConfig disabled with llmsContextGeneration", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.llmsContextGeneration = {};
      json.generatePortal.portalSettings.aiAssistMenu = { enable: false };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(
      aiAssistMenu?.enable,
      "aiAssistMenu.enable should be false",
    ).toBeFalsy();

    expect(
      fs.existsSync(path.join(directoryPath, "llms.txt")),
      "llms.txt should be present",
    ).toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms-full.txt")),
      "llms-full.txt should be present",
    ).toBe(true);

    const llmsPagesDir = path.join(directoryPath, "llms-pages");
    expect(
      fs.existsSync(llmsPagesDir),
      "llms-pages directory should be present",
    ).toBe(true);

    const llmsPagesContents = fs.readdirSync(llmsPagesDir);
    expect(llmsPagesContents, "llms-pages should only contain http").toEqual([
      "http",
    ]);
  });

  test("AIAssistMenuConfig disabled with llmsContextGeneration and initial platform", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.llmsContextGeneration = {};
      json.generatePortal.portalSettings.aiAssistMenu = { enable: false };
      json.generatePortal.portalSettings.initialPlatform = "python_generic_lib";
      json.generatePortal.portalSettings.languageSettings = {
        http_curl_v1: { disableSdkDownload: true },
        cs_net_standard_lib: { disableSdkDownload: false },
        java_eclipse_jre_lib: { disableSdkDownload: false },
        php_generic_lib_v2: { disableSdkDownload: false },
        python_generic_lib: { disableSdkDownload: false },
        ruby_generic_lib: { disableSdkDownload: false },
        ts_generic_lib: { disableSdkDownload: false },
        go_generic_lib: { disableSdkDownload: false },
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(
      aiAssistMenu?.enable,
      "aiAssistMenu.enable should be false",
    ).toBeFalsy();

    expect(
      config.initialPlatform,
      "initialPlatform should be python_generic_lib",
    ).toBe("python_generic_lib");

    expect(
      fs.existsSync(path.join(directoryPath, "llms.txt")),
      "llms.txt should be present",
    ).toBe(true);

    expect(
      fs.existsSync(path.join(directoryPath, "llms-full.txt")),
      "llms-full.txt should be present",
    ).toBe(true);

    const llmsPagesDir = path.join(directoryPath, "llms-pages");
    expect(
      fs.existsSync(llmsPagesDir),
      "llms-pages directory should be present",
    ).toBe(true);

    const llmsPagesContents = fs.readdirSync(llmsPagesDir);
    expect(llmsPagesContents, "llms-pages should only contain python").toEqual([
      "python",
    ]);
  });

  test("llms-pages contains all language subdirectories with no modifications", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    const zipFilePath = createAndReturnZipFile("data/src", tempDir);

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const llmsPagesDir = path.join(directoryPath, "llms-pages");
    expect(
      fs.existsSync(llmsPagesDir),
      "llms-pages directory should be present",
    ).toBe(true);

    const expectedLangDirs = [
      "go",
      "http",
      "java",
      "net-standard-library",
      "php",
      "python",
      "ruby",
      "typescript",
    ];
    for (const lang of expectedLangDirs) {
      expect(
        fs.existsSync(path.join(llmsPagesDir, lang)),
        `llms-pages/${lang} directory should be present`,
      ).toBe(true);
    }
  });

  test("ValidationError", async ({ request }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {
          chatgpt: false,
          claude: false,
          perplexity: false,
          grok: false,
          googleAiStudio: false,
        },
        showCopyPage: false,
        showViewAsMarkdown: false,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const postResponse = await generatePortalAsync(request, zipFilePath);
    if (!postResponse) throw new Error("No response received");
    expect(postResponse.ok()).toBeTruthy();

    const { id } = await postResponse.json();
    expect(id).toBeTruthy();

    for (let attempt = 0; attempt < 60; attempt++) {
      const statusResponse = await getStatus(request, id);
      const contentType = statusResponse.headers()["content-type"] ?? "";

      if (contentType.includes("application/json")) {
        const json = await statusResponse.json();
        if (json?.status === "ValidationError") {
          expect(
            json.errors,
            "ValidationError errors should mention aiAssistMenu",
          ).toBeDefined();
          return;
        }
      }

      await new Promise((res) => setTimeout(res, 2000));
    }

    throw new Error("Timed out waiting for ValidationError status.");
  });

  test("multiple tools hidden claude perplexity grok false", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {
          chatgpt: true,
          claude: false,
          perplexity: false,
          grok: false,
          googleAiStudio: true,
        },
        showCopyPage: true,
        showViewAsMarkdown: true,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);
    expect(aiAssistMenu?.tools?.chatgpt, "chatgpt should be true").toBe(true);
    expect(aiAssistMenu?.tools?.claude, "claude should be false").toBe(false);
    expect(aiAssistMenu?.tools?.perplexity, "perplexity should be false").toBe(
      false,
    );
    expect(aiAssistMenu?.tools?.grok, "grok should be false").toBe(false);
    expect(
      aiAssistMenu?.tools?.googleAiStudio,
      "googleAiStudio should be true",
    ).toBe(true);
    expect(aiAssistMenu?.showCopyPage, "showCopyPage should be true").toBe(
      true,
    );
    expect(
      aiAssistMenu?.showViewAsMarkdown,
      "showViewAsMarkdown should be true",
    ).toBe(true);
  });

  test("all tools false with showCopyPage and showViewAsMarkdown true", async ({
    request,
  }, testInfo) => {
    test.setTimeout(0);

    const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    copyDirectory("data/src", path.join(tempDir, "src"));

    modifyJsonFile(path.join(tempDir, "src/APIMATIC-BUILD.json"), (json) => {
      json.generatePortal.portalSettings.aiAssistMenu = {
        enable: true,
        tools: {
          chatgpt: false,
          claude: false,
          perplexity: false,
          grok: false,
          googleAiStudio: false,
        },
        showCopyPage: true,
        showViewAsMarkdown: true,
      };
      return json;
    });

    const zipFilePath = createAndReturnZipFile(
      path.join(tempDir, "src"),
      tempDir,
    );

    const response = await generatePortalWithAsync(request, zipFilePath);
    if (!response) throw new Error("No response received");
    expect(response.ok()).toBeTruthy();

    const buffer = await response.body();
    const directoryPath = extractZipFile(buffer, tempDir);

    const config = parsePortalConfig(
      path.join(directoryPath, "static/js/portal.js"),
    );
    const aiAssistMenu = config.aiAssistMenu as any;

    expect(aiAssistMenu?.enable).toBe(true);

    for (const tool of ALL_TOOL_KEYS) {
      expect(aiAssistMenu?.tools?.[tool], `tools.${tool} should be false`).toBe(
        false,
      );
    }

    expect(aiAssistMenu?.showCopyPage, "showCopyPage should be true").toBe(
      true,
    );
    expect(
      aiAssistMenu?.showViewAsMarkdown,
      "showViewAsMarkdown should be true",
    ).toBe(true);
  });
});

async function generatePortalWithAsync(
  request: APIRequestContext,
  filePath: string,
): Promise<APIResponse | undefined> {
  const postResponse = await generatePortalAsync(request, filePath);
  console.log(`POST Response Status for ${filePath}:`, postResponse.status());
  console.log(`POST Response for ${filePath}:`, await postResponse.json());
  expect(postResponse.ok()).toBeTruthy();

  const { id } = await postResponse.json();
  expect(id).toBeTruthy();

  while (true) {
    const statusResponse = await getStatus(request, id);

    if (!statusResponse.ok()) break;

    const contentType = statusResponse.headers()["content-type"] ?? "";

    if (contentType.includes("application/json")) {
      const json = await statusResponse.json();
      if (
        json.status &&
        typeof json.status === "string" &&
        ["failed", "validationerror"].includes(json.status.toLowerCase())
      ) {
        break;
      }
    }

    if (
      contentType.includes("application/zip") ||
      contentType.includes("application/octet-stream")
    ) {
      return statusResponse;
    }

    await new Promise((res) => setTimeout(res, 2000));
  }
}
