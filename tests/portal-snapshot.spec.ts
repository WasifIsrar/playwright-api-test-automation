import { test, expect, APIRequestContext, APIResponse } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { generatePortalAsync, getStatus } from "../endpoints/PortalEndpoints";
import { extractZipFile, normalizeText } from "../utils/fileUtils";

const BUILDS = ["indexable", "non-indexable", "versioned"];
const SNAPSHOTS_DIR = path.resolve("snapshots");

const TEXT_EXTENSIONS = new Set([
  ".html",
  ".js",
  ".css",
  ".json",
  ".txt",
  ".xml",
  ".md",
  ".map",
  ".svg",
  ".yaml",
  ".yml",
]);

test.describe.parallel("Portal Snapshot Tests", () => {
  for (const name of BUILDS) {
    test(`Verifies Portal Snapshot for ${name}`, async ({
      request,
    }, testInfo) => {
      test.setTimeout(0);

      const zipPath = path.resolve("data", `${name}.zip`);

      console.log(`Running snapshot test for build: ${name}`);

      // Create temp directory for extraction
      const tempDir = path.dirname(testInfo.outputPath("dummy.txt"));
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      // Generate portal via async polling flow
      const response = await generatePortalWithAsync(request, zipPath);
      expect(
        response,
        `Portal generation returned no response for ${name}`,
      ).toBeTruthy();
      console.log(`Portal generation status for ${name}:`, response!.status());
      expect(response!.ok()).toBeTruthy();

      // Extract the returned portal zip
      const buffer = await response!.body();
      const extractedDir = extractZipFile(buffer, tempDir);
      console.log(`Portal extracted to: ${extractedDir}`);

      const snapshotDir = path.join(SNAPSHOTS_DIR, name);

      // Compare against saved snapshot
      console.log(`Comparing portal output with snapshot at: ${snapshotDir}`);

      const snapshotFiles = getAllFilesRecursive(snapshotDir);
      const extractedFileSet = new Set(getAllFilesRecursive(extractedDir));

      const changedFiles: Array<{ diff: string }> = [];
      const missingFiles: string[] = [];
      const newFiles: string[] = [];

      for (const relPath of snapshotFiles) {
        const snapshotFile = path.join(snapshotDir, relPath);
        const actualFile = path.join(extractedDir, relPath);

        extractedFileSet.delete(relPath);

        if (!fs.existsSync(actualFile)) {
          missingFiles.push(relPath);
          continue;
        }

        if (isTextFile(relPath)) {
          const expected = normalizeText(fs.readFileSync(snapshotFile, "utf8"));
          const actual = normalizeText(fs.readFileSync(actualFile, "utf8"));
          if (expected !== actual) {
            changedFiles.push({
              diff: computeUnifiedDiff(expected, actual, relPath),
            });
          }
        } else {
          const expected = fs.readFileSync(snapshotFile);
          const actual = fs.readFileSync(actualFile);
          if (!expected.equals(actual)) {
            changedFiles.push({
              diff: `diff --git a/${relPath} b/${relPath}\n[Binary file differs]\n`,
            });
          }
        }
      }

      // Files present in generated portal but absent from snapshot
      for (const relPath of extractedFileSet) {
        newFiles.push(relPath);
      }

      const hasDifferences = changedFiles.length > 0 || missingFiles.length > 0;

      // ── Build and attach the diff report ─────────────────────────────────
      if (hasDifferences || newFiles.length > 0) {
        let report = `Portal Snapshot Diff Report: ${name}\n`;
        report += "=".repeat(60) + "\n\n";

        if (missingFiles.length > 0) {
          report += `MISSING FILES (in snapshot but absent from generated portal): ${missingFiles.length}\n`;
          missingFiles.forEach((f) => (report += `  - ${f}\n`));
          report += "\n";
        }

        if (newFiles.length > 0) {
          report += `NEW FILES (in generated portal but not yet in snapshot): ${newFiles.length}\n`;
          newFiles.forEach((f) => (report += `  + ${f}\n`));
          report += "\n";
        }

        if (changedFiles.length > 0) {
          report += `CHANGED FILES: ${changedFiles.length}\n\n`;
          for (const { diff } of changedFiles) {
            report += diff + "\n";
          }
        }

        // Save diff to disk so it's accessible even when the HTML report fails to load
        const diffsDir = path.resolve("test-results", "diffs");
        fs.mkdirSync(diffsDir, { recursive: true });
        const diffFilePath = path.join(diffsDir, `${name}-snapshot.diff`);
        fs.writeFileSync(diffFilePath, report, "utf8");
        console.log(`Diff report saved to: ${diffFilePath}`);

        console.log(report);
        await testInfo.attach("snapshot-diff.diff", {
          body: report,
          contentType: "text/x-diff",
        });
      } else {
        console.log(`All files match snapshot for ${name}.`);
      }

      // ── Assert ────────────────────────────────────────────────────────────
      const summary = [
        changedFiles.length > 0 ? `${changedFiles.length} changed` : "",
        missingFiles.length > 0 ? `${missingFiles.length} missing` : "",
      ]
        .filter(Boolean)
        .join(", ");

      expect(
        changedFiles.length,
        `${changedFiles.length} file(s) differ from snapshot for "${name}". See "snapshot-diff" attachment.`,
      ).toBe(0);

      expect(
        missingFiles.length,
        `${missingFiles.length} snapshot file(s) missing in generated portal for "${name}". See "snapshot-diff" attachment.`,
      ).toBe(0);
    });
  }
});

function getAllFilesRecursive(dir: string, baseDir: string = dir): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getAllFilesRecursive(fullPath, baseDir));
    } else {
      // Normalize to forward slashes for cross-platform consistency
      files.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    }
  }
  return files;
}

function isTextFile(filePath: string): boolean {
  return TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function computeUnifiedDiff(
  expected: string,
  actual: string,
  filePath: string,
  ctx = 3,
): string {
  const oldLines = expected.split("\n");
  const newLines = actual.split("\n");
  const maxLen = Math.max(oldLines.length, newLines.length);

  // Find all positions where lines differ
  const changes: number[] = [];
  for (let i = 0; i < maxLen; i++) {
    if (oldLines[i] !== newLines[i]) changes.push(i);
  }
  if (changes.length === 0) return "";

  // Cluster nearby changes into hunks (changes within 2*ctx+1 of each other share a hunk)
  const hunkRanges: Array<[number, number]> = [];
  let clusterStart = changes[0];
  let clusterEnd = changes[0];
  for (let i = 1; i < changes.length; i++) {
    if (changes[i] - clusterEnd <= ctx * 2 + 1) {
      clusterEnd = changes[i];
    } else {
      hunkRanges.push([
        Math.max(0, clusterStart - ctx),
        Math.min(maxLen - 1, clusterEnd + ctx),
      ]);
      clusterStart = changes[i];
      clusterEnd = changes[i];
    }
  }
  hunkRanges.push([
    Math.max(0, clusterStart - ctx),
    Math.min(maxLen - 1, clusterEnd + ctx),
  ]);

  let out = `diff --git a/${filePath} b/${filePath}\n`;
  out += `--- a/${filePath}\n`;
  out += `+++ b/${filePath}\n`;

  for (const [from, to] of hunkRanges) {
    const lines: string[] = [];
    let oldCount = 0;
    let newCount = 0;

    for (let i = from; i <= to; i++) {
      const hasOld = i < oldLines.length;
      const hasNew = i < newLines.length;
      const changed = oldLines[i] !== newLines[i];

      if (!changed && hasOld) {
        lines.push(` ${oldLines[i]}`);
        oldCount++;
        newCount++;
      } else {
        if (hasOld) {
          lines.push(`-${oldLines[i]}`);
          oldCount++;
        }
        if (hasNew) {
          lines.push(`+${newLines[i]}`);
          newCount++;
        }
      }
    }

    out += `@@ -${from + 1},${oldCount} +${from + 1},${newCount} @@\n`;
    out += lines.join("\n") + "\n";
  }

  return out;
}

async function generatePortalWithAsync(
  request: APIRequestContext,
  filePath: string,
): Promise<APIResponse | undefined> {
  const postResponse = await generatePortalAsync(request, filePath);
  const postData = await postResponse.json();
  console.log(`POST Response for ${filePath}:`, postData);
  expect(postResponse.ok()).toBeTruthy();

  const id = postData.id;
  expect(id, "Portal generation ID should be present").toBeTruthy();

  while (true) {
    const statusResponse = await getStatus(request, id);

    if (!statusResponse.ok()) {
      console.log(`Status check failed: ${statusResponse.status()}`);
      return undefined;
    }

    const contentType = statusResponse.headers()["content-type"] ?? "";

    if (contentType.includes("application/json")) {
      const statusJson = await statusResponse.json();
      if (statusJson.status?.toLowerCase() === "failed") {
        console.log(`Portal generation failed:`, statusJson);
        return undefined;
      }
    } else if (
      contentType.includes("application/zip") ||
      contentType.includes("application/octet-stream")
    ) {
      return statusResponse;
    }

    await new Promise((res) => setTimeout(res, 2000));
  }
}
