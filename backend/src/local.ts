import "./load-env.js";
import express from "express";
import { ApiError } from "./auth.js";
import {
  createUploadUrl,
  deleteImage,
  getGallery,
  putGallery,
} from "./api.js";

const PORT = Number(process.env.PORT ?? 3000);
const app = express();
app.use(express.json({ limit: "1mb" }));

function applyCors(req: express.Request, res: express.Response) {
  const origin = req.get("origin");
  const configured = process.env.CORS_ORIGIN ?? "*";

  if (configured === "*" || !origin) {
    res.setHeader("Access-Control-Allow-Origin", configured);
  } else if (origin === configured || isLocalOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", configured);
  }

  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
}

function isLocalOrigin(origin: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

app.options(["/gallery", "/upload-url", "/image"], (req, res) => {
  applyCors(req, res);
  res.sendStatus(204);
});

app.get("/gallery", async (req, res) => {
  await handle(req, res, () =>
    getGallery({ authHeader: req.get("authorization"), body: null })
  );
});

app.put("/gallery", async (req, res) => {
  await handle(req, res, () =>
    putGallery({
      authHeader: req.get("authorization"),
      body: JSON.stringify(req.body),
    })
  );
});

app.post("/upload-url", async (req, res) => {
  await handle(req, res, () =>
    createUploadUrl({
      authHeader: req.get("authorization"),
      body: JSON.stringify(req.body),
    })
  );
});

app.delete("/image", async (req, res) => {
  await handle(req, res, () =>
    deleteImage({
      authHeader: req.get("authorization"),
      body: JSON.stringify(req.body),
      query: req.query as Record<string, string | undefined>,
    })
  );
});

async function handle(
  req: express.Request,
  res: express.Response,
  fn: () => Promise<unknown>
) {
  applyCors(req, res);
  try {
    res.json(await fn());
  } catch (err) {
    if (err instanceof ApiError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    if (
      err instanceof Error &&
      (err.name === "CredentialsProviderError" ||
        err.message.includes("Could not load credentials"))
    ) {
      console.error(err);
      res.status(503).json({
        error:
          "AWS credentials not configured. Add AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY to backend/.env, or run `aws configure`.",
      });
      return;
    }
    if (
      err instanceof Error &&
      (err.name === "AccessDenied" ||
        err.message.includes("not authorized to perform"))
    ) {
      console.error(err);
      res.status(403).json({
        error:
          "AWS access denied. The IAM user needs s3:GetObject and s3:PutObject on bucket www.adia.club.",
      });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
}

app.listen(PORT, () => {
  console.log(`Local API ready at http://localhost:${PORT}`);
});
