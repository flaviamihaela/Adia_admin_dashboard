import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { corsHeaders, ApiError } from "./auth.js";
import {
  createUploadUrl,
  deleteImage,
  getGallery,
  putGallery,
} from "./api.js";

export async function handler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  const method = event.requestContext.http.method;
  const path = event.rawPath;

  if (method === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders() };
  }

  const ctx = {
    authHeader:
      event.headers?.authorization ?? event.headers?.Authorization,
    body: event.body,
    query: event.queryStringParameters ?? undefined,
  };

  try {
    if (method === "GET" && path === "/gallery") {
      return json(200, await getGallery(ctx));
    }
    if (method === "POST" && path === "/upload-url") {
      return json(200, await createUploadUrl(ctx));
    }
    if (method === "DELETE" && path === "/image") {
      return json(200, await deleteImage(ctx));
    }
    if (method === "PUT" && path === "/gallery") {
      return json(200, await putGallery(ctx));
    }

    return json(404, { error: "Not found" });
  } catch (err) {
    if (err instanceof ApiError) {
      return json(err.statusCode, { error: err.message });
    }
    console.error(err);
    return json(500, { error: "Internal server error" });
  }
}

function json(statusCode: number, data: unknown) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(data),
  };
}
