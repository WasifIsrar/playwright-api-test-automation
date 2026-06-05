import { APIResponse, expect, test } from "@playwright/test";
import { validateV2ViaFile } from "../endpoints/ValidateEndpoints";

test.describe("Tests Validate Via v2 Endpoint", () => {
  test("Verifies Spec file with Custom Ruleset - Rule Violated", async ({
    request,
  }) => {
    test.setTimeout(0);
    const response: APIResponse = await validateV2ViaFile(
      request,
      "data/ruleset-invalid.zip"
    );
    console.log(`Validate-V2-Via-File API Response:`, response.status());
    expect(response.ok()).toBeTruthy();

    const responseBody = await response.json();
    console.log(`Validate-V2-Via-File Response Body:`, responseBody);

    // Assert validation isSuccess is true
    expect(responseBody.validation.isSuccess).toBe(true);

    // Assert linting isSuccess is false
    expect(responseBody.linting.isSuccess).toBe(false);
  });

  test("Verifies Spec file with Custom Ruleset - Rule Satisfied", async ({
    request,
  }) => {
    test.setTimeout(0);
    const response: APIResponse = await validateV2ViaFile(
      request,
      "data/ruleset-valid.zip"
    );
    console.log(`Validate-V2-Via-File API Response:`, response.status());
    expect(response.ok()).toBeTruthy();

    const responseBody = await response.json();
    console.log(`Validate-V2-Via-File Response Body:`, responseBody);

    // Assert validation isSuccess is true
    expect(responseBody.validation.isSuccess).toBe(true);

    // Assert linting isSuccess is false
    expect(responseBody.linting.isSuccess).toBe(true);
  });
});
