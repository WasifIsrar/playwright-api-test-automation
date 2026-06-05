import { APIRequestContext } from "playwright/test";
import { ValidateRoutes } from "../routes";
import * as fs from "fs";

export async function validateV2ViaFile(
  request: APIRequestContext,
  filePath: string
) {
  const response = await request.post(ValidateRoutes.validateV2ViaFileUrl, {
    multipart: {
      file: fs.createReadStream(filePath),
    },
  });
  return response;
}
