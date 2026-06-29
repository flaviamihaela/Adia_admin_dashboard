# adia.club Admin Dashboard

Tiny admin panel for managing the **www.adia.club** media gallery stored in S3.

- **Frontend:** React + Vite, hosted on **AWS Amplify**
- **Backend:** AWS Lambda + API Gateway (Serverless Framework)

## Features

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/gallery` | GET | List gallery items with presigned thumbnail URLs |
| `/gallery` | PUT | Replace gallery order / items in `gallery.json` |
| `/upload-url` | POST | Get S3 presigned PUT URL for a new file |
| `/image` | DELETE | Remove item from `gallery.json` (file stays in S3) |

All endpoints require a Google ID token (`Authorization: Bearer <token>`).

## Prerequisites

- Node.js 20+
- AWS account with an S3 bucket
- [Google Cloud OAuth client](https://console.cloud.google.com/apis/credentials) (Web application)

### Google OAuth setup

1. Create an OAuth 2.0 **Web client** in Google Cloud Console.
2. Add authorized JavaScript origins:
   - `http://localhost:5173` (dev)
   - Your Amplify URL (e.g. `https://main.d1234.amplifyapp.com`)
   - Custom domain if you add one
3. Copy the **Client ID** — use it in both frontend and backend env.

### S3 setup

1. Create a bucket (or use your existing adia.club bucket).
2. Upload an initial manifest:

```json
{
  "site": "www.adia.club",
  "updatedAt": "2026-01-01T00:00:00.000Z",
  "items": []
}
```

Save as `www.adia.club/gallery.json` in the bucket.

3. Media files are stored under `media/www.adia.club/<uuid>-<filename>`.
4. Optional low-res thumbnails under `thumbnails/www.adia.club/...` (falls back to full media URL).
5. **Configure bucket CORS** (required for browser uploads):

   S3 Console → bucket `www.adia.club` → **Permissions** → **Cross-origin resource sharing (CORS)** → Edit, paste from `docs/s3-cors.json`. Add your Amplify URL to `AllowedOrigins` when you deploy.


## Configuration

### Backend (`backend/.env`)

```bash
cp backend/.env.example backend/.env
```

| Variable | Description |
|----------|-------------|
| `S3_BUCKET` | S3 bucket name |
| `GALLERY_KEY` | Path to manifest (default: `www.adia.club/gallery.json`) |
| `GOOGLE_CLIENT_ID` | Same client ID as frontend |
| `ALLOWED_EMAILS` | Comma-separated allowlist (empty = any Google account) |
| `CORS_ORIGIN` | Amplify app URL (e.g. `https://main.d1234.amplifyapp.com`) |

### Frontend (`frontend/.env`)

```bash
cp frontend/.env.example frontend/.env
```

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | API Gateway URL (no trailing slash) |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |

## Local development

```bash
# Install dependencies
cd backend && npm install
cd ../frontend && npm install

# Terminal 1 — API (loads backend/.env automatically, no Serverless account needed)
cd backend && npm run dev

# Terminal 2 — UI
cd frontend && npm run dev
```

Open http://localhost:5173, sign in with Google, manage the gallery.

## Deploy

Production uses two parts: **Lambda API** (Serverless) + **Amplify Hosting** (frontend).

### 1. Deploy the backend

**Manual deploy:**

```bash
cd backend
npm install
npm run deploy
```

**Automatic deploy (GitHub Actions):**

Pushes to `main` that touch `backend/` trigger `.github/workflows/deploy-backend.yml`, which deploys with `--stage prod`.

Add these [repository secrets](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions) under **Settings → Secrets and variables → Actions**:

| Secret | Required | Description |
|--------|----------|-------------|
| `AWS_ACCESS_KEY_ID` | Yes | IAM user access key for deployment |
| `AWS_SECRET_ACCESS_KEY` | Yes | IAM user secret key |
| `S3_BUCKET` | Yes | Gallery S3 bucket name |
| `GOOGLE_CLIENT_ID` | Yes | Google OAuth client ID |
| `ALLOWED_EMAILS` | Yes | Comma-separated allowed Gmail addresses |
| `CORS_ORIGIN` | Yes | Amplify app URL (e.g. `https://main.d1234.amplifyapp.com`) |
| `AWS_REGION` | No | Defaults to `us-east-1` if unset |
| `GALLERY_KEY` | No | Defaults to `www.adia.club/gallery.json` if unset |

The IAM user needs permissions to create/update Lambda, API Gateway, CloudFormation, and IAM roles (Serverless default deploy). It also needs `s3:GetObject` + `s3:PutObject` on the gallery bucket — the deployed Lambda uses a separate execution role for runtime S3 access.

You can also trigger a deploy manually: **Actions → Deploy Lambda Backend → Run workflow**.

Copy the **HTTP API URL** from the deploy output (e.g. `https://abc123.execute-api.us-east-1.amazonaws.com`). CI deploys to stage `prod`; local `npm run deploy` uses stage `dev` by default.

### 2. Deploy the frontend with Amplify

1. Push this repo to GitHub, GitLab, or Bitbucket.
2. Open [AWS Amplify Console](https://console.aws.amazon.com/amplify/) → **Create new app** → **Host web app**.
3. Connect your repository and branch.
4. Amplify detects `amplify.yml` at the repo root and builds the `frontend/` app automatically.
5. Under **Environment variables**, add:

| Variable | Value |
|----------|-------|
| `VITE_API_URL` | Your API Gateway URL from step 1 |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |

6. Save and deploy.

Amplify builds on every push to the connected branch.

### 3. Finish Google OAuth

After the first Amplify deploy, copy your app URL and add it to **Authorized JavaScript origins** in Google Cloud Console.

Update `CORS_ORIGIN` in the Lambda environment to match, then redeploy the backend if needed:

```bash
cd backend && npm run deploy
```

### Optional: custom domain

In Amplify → **Domain management**, add a domain (e.g. `admin.adia.club`). Update Google OAuth origins and `CORS_ORIGIN` to match.

## Gallery item shape

```json
{
  "id": "uuid",
  "name": "photo.jpg",
  "key": "media/www.adia.club/uuid-photo.jpg",
  "type": "image",
  "order": 0
}
```

## Upload flow

1. Client calls `POST /upload-url` with `{ filename, contentType }`.
2. Backend returns `{ uploadUrl, item }`.
3. Client uploads the file directly to S3 via the presigned URL.
4. Client calls `PUT /gallery` with the updated items array including the new item.

## Project structure

```
admin/
├── .github/
│   └── workflows/
│       └── deploy-backend.yml
├── amplify.yml       # Amplify Hosting build config
├── backend/          # Lambda + Serverless
│   ├── src/
│   │   ├── handler.ts
│   │   ├── api.ts
│   │   ├── gallery.ts
│   │   └── auth.ts
│   └── serverless.yml
├── frontend/         # React dashboard (Amplify appRoot)
└── sample-gallery.json
```
