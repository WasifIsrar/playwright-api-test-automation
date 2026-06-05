import * as fs from "fs";
import * as path from "path";
import * as vm from "vm";
import AdmZip from "adm-zip";

export function extractZipFile(buffer: Buffer, directoryPath: string): string {
  const tempZipPath: string = path.resolve(directoryPath, "response.zip");

  fs.writeFileSync(tempZipPath, buffer);

  // Extract the zip file
  const zip: AdmZip = new AdmZip(tempZipPath);
  const extractDir: string = path.resolve(directoryPath, "extracted");
  zip.extractAllTo(extractDir, true);
  return extractDir;
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, "\n") // Normalize line endings
    .replace(/\s+$/gm, "") // Remove trailing whitespace from each line
    .trim(); // Remove leading/trailing whitespace
}

export function readFile(filePath: string): string {
  return fs.readFileSync(filePath, "utf8");
}

/**
 * Reads and parses a JSON file, returning its contents as an object.
 * @param filePath Path to the JSON file.
 * @returns Parsed JSON object.
 */
export function readJsonFile<T = any>(filePath: string): T {
  const jsonContent = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return jsonContent;
}

export function createAndReturnZipFile(
  sourcePath: string,
  destinationPath: string
) {
  const zip = new AdmZip();
  zip.addLocalFolder(sourcePath);
  const outputZipPath = path.join(destinationPath, "src.zip");
  zip.writeZip(outputZipPath);
  return outputZipPath;
}

/**
 * Modifies a JSON file by applying a function to its contents and saving the result.
 * @param filePath Path to the JSON file.
 * @param modifier Function that receives and returns the modified object.
 */
export function modifyJsonFile<T = any>(
  filePath: string,
  modifier: (data: T) => T
): void {
  const data = readJsonFile<T>(filePath);
  const modifiedData = modifier(data);
  fs.writeFileSync(filePath, JSON.stringify(modifiedData, null, 2), "utf8");
}

/**
 * Recursively copies a directory from sourceDir to destDir.
 * @param sourceDir Path to the source directory.
 * @param destDir Path to the destination directory.
 */
export function copyDirectory(sourceDir: string, destDir: string): void {
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  fs.cpSync(sourceDir, destDir, { recursive: true });
}

/**
 * Reads a portal.js file and extracts the config object passed to
 * `window.APIMaticDevPortal.show({...})`, returning it as a plain object.
 *
 * Usage in a test:
 *   const config = parsePortalConfig(path.join(extractDir, "static/js/portal.js"));
 *   expect(config.useLegacyApiPlayground).toBe(false);
 *
 * @param filePath Absolute path to portal.js
 * @returns The parsed config object
 */
export function parsePortalConfig(filePath: string): Record<string, unknown> {
  const content = fs.readFileSync(filePath, "utf8");

  const showMatch = content.match(/\.show\s*\(\s*\{/);
  if (!showMatch || showMatch.index === undefined) {
    throw new Error(`Could not find .show({ in: ${filePath}`);
  }

  const openBrace = content.indexOf("{", showMatch.index + showMatch[0].indexOf("{"));

  // Walk characters to find the matching closing brace
  let depth = 0;
  let closeIndex = -1;
  for (let i = openBrace; i < content.length; i++) {
    if (content[i] === "{") depth++;
    else if (content[i] === "}") {
      depth--;
      if (depth === 0) {
        closeIndex = i;
        break;
      }
    }
  }

  if (closeIndex === -1) {
    throw new Error(`Unbalanced braces in: ${filePath}`);
  }

  const objectLiteral = content.slice(openBrace, closeIndex + 1);

  // Evaluate in an empty sandbox — no access to Node globals
  return vm.runInNewContext(`(${objectLiteral})`, Object.create(null));
}
