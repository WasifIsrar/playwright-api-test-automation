import { request, APIRequestContext, APIResponse } from "@playwright/test";
import * as fs from "fs";
import { PortalRoutes } from "../routes";

export async function generatePortalAsync(request: any, filePath: string) {
  const response = await request.post(PortalRoutes.asyncPortalUrl, {
    multipart: {
      file: fs.createReadStream(filePath),
    },
  });
  return response;
}

export async function getStatus(
  request: APIRequestContext,
  id: string
): Promise<APIResponse> {
  const url = PortalRoutes.portalGenerationStatusUrl(id);
  const response = await request.get(url);
  return response;
}


export async function generatePortalSync(
  request: APIRequestContext,
  filePath: string
): Promise<APIResponse> {
  const response = await request.post(PortalRoutes.portalGenerationTitanUrl, {
    multipart: {
      file: fs.createReadStream(filePath),
    },
  });
  return response;
}
