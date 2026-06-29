# Deploy checklist — adia.club admin

Production = **Lambda API** (eu-north-1) + **Amplify** (frontend) + **S3** (`www.adia.club`).

---

## Step 1 — Push to GitHub

```powershell
cd "c:\Users\flavi\OneDrive\Desktop\Chatbase\admin"
git init
git add .
git commit -m "Initial admin dashboard"
git branch -M main
git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git
git push -u origin main
```

---

## Step 2 — Deploy the backend (Lambda)

### Option A: Manual (fastest first time)

In PowerShell, from `backend/`:

```powershell
cd backend
$env:AWS_REGION = "eu-north-1"
$env:S3_BUCKET = "www.adia.club"
$env:GALLERY_KEY = "gallery.json"
$env:GOOGLE_CLIENT_ID = "YOUR_GOOGLE_CLIENT_ID"
$env:ALLOWED_EMAILS = "adia.asociatie@gmail.com,flavia.m.dumitrica@gmail.com"
$env:CORS_ORIGIN = "*"   # tighten after Amplify deploy
npm install
npm run build
npx serverless deploy --stage prod
```

Copy the **HTTP API URL** from the output, e.g.:
`https://xxxxxxxx.execute-api.eu-north-1.amazonaws.com`

### Option B: GitHub Actions (auto on push)

Repo → **Settings → Secrets and variables → Actions** → add:

| Secret | Value |
|--------|-------|
| `AWS_ACCESS_KEY_ID` | IAM deploy user key |
| `AWS_SECRET_ACCESS_KEY` | IAM deploy user secret |
| `AWS_REGION` | `eu-north-1` |
| `S3_BUCKET` | `www.adia.club` |
| `GALLERY_KEY` | `gallery.json` |
| `GOOGLE_CLIENT_ID` | your client ID |
| `ALLOWED_EMAILS` | `adia.asociatie@gmail.com,flavia.m.dumitrica@gmail.com` |
| `CORS_ORIGIN` | Amplify URL (use `*` first, update later) |

Then: **Actions → Deploy Lambda Backend → Run workflow**

### IAM for deploy user

Needs Serverless deploy (Lambda, API Gateway, CloudFormation, IAM roles) **plus** S3 access on the bucket. The Lambda execution role gets S3 permissions from `serverless.yml` automatically.

---

## Step 3 — Deploy the frontend (Amplify)

1. [AWS Amplify Console](https://eu-north-1.console.aws.amazon.com/amplify/home?region=eu-north-1) → **Create new app** → **Host web app**
2. Connect GitHub → select repo → branch `main`
3. Amplify reads `amplify.yml` automatically
4. **Environment variables**:

| Variable | Value |
|----------|-------|
| `VITE_API_URL` | API URL from Step 2 (no trailing slash) |
| `VITE_GOOGLE_CLIENT_ID` | same as backend |

5. **Save and deploy**

Copy your Amplify URL, e.g. `https://main.dxxxxxxxx.amplifyapp.com`

---

## Step 4 — Wire up production URLs

### Google OAuth

[Credentials](https://console.cloud.google.com/apis/credentials) → your Web client → **Authorized JavaScript origins** → add:

```
https://main.dxxxxxxxx.amplifyapp.com
```

### S3 CORS (for uploads)

S3 → `www.adia.club` → **Permissions → CORS** → include both localhost and Amplify:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedOrigins": [
      "http://localhost:5173",
      "https://main.dxxxxxxxx.amplifyapp.com"
    ],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

### Lambda CORS

Update `CORS_ORIGIN` to your Amplify URL and redeploy backend:

```powershell
$env:CORS_ORIGIN = "https://main.dxxxxxxxx.amplifyapp.com"
npx serverless deploy --stage prod
```

Or update the `CORS_ORIGIN` GitHub secret and re-run the workflow.

---

## Step 5 — Test production

1. Open Amplify URL → sign in with Google
2. Gallery loads from S3
3. Upload an image
4. Reorder and delete

---

## Optional: custom domain

Amplify → **Domain management** → add e.g. `admin.adia.club`

Then update: Google OAuth origins, S3 CORS, Lambda `CORS_ORIGIN`.

---

## Quick reference

| Component | Where |
|-----------|-------|
| Frontend | Amplify Hosting |
| API | `https://xxx.execute-api.eu-north-1.amazonaws.com` |
| Gallery manifest | `s3://www.adia.club/gallery.json` |
| Media uploads | `s3://www.adia.club/media/www.adia.club/...` |
