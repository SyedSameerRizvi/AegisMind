# Deploying AegisMind RAG

AegisMind is a **split deployment** because the backend is a heavy
PyTorch + cross-encoder service that cannot run on static/serverless hosts:

```
┌─────────────────────┐         HTTPS          ┌──────────────────────────────┐
│  Frontend (Netlify) │  ───────────────────▶  │  Backend (Hugging Face Spaces)│
│  static React build │   VITE_API_BASE points  │  FastAPI + Qdrant + Groq      │
└─────────────────────┘   to the backend URL    └──────────────────────────────┘
```

- **Frontend → Netlify** (free static hosting)
- **Backend → Hugging Face Spaces** (free Docker hosting with enough RAM for PyTorch)

> ⚠️ **Rotate your Groq key first.** The key used during development was exposed
> in chat. Generate a fresh one at https://console.groq.com/keys and use that
> below. Never commit it — it goes in host secrets only.

---

## Prerequisites
- The project pushed to a **GitHub repo** (root = the `secops-rag` folder, so
  `Dockerfile` and `netlify.toml` sit at the repo root).
- A free **Hugging Face** account and a free **Netlify** account.
- A fresh **Groq API key**.

---

## Part A — Backend on Hugging Face Spaces

1. Go to https://huggingface.co/new-space.
   - **Space SDK:** `Docker` → `Blank`.
   - Name it e.g. `aegismind`. Note the resulting URL:
     `https://<your-username>-aegismind.hf.space`.

2. Push the backend into the Space repo. The Space needs, at its root:
   `Dockerfile`, `requirements.txt`, the `app/` folder, and the `scripts/`
   folder. (The `.dockerignore` already excludes the `frontend/`.)
   You can either `git push` these files to the Space's git remote, or drag-drop
   them in the Space's **Files** tab.

3. Tell the Space which port to expose. Either rely on the default (the
   Dockerfile already uses `7860`) or add this front-matter to the Space's
   `README.md`:
   ```
   ---
   title: AegisMind
   sdk: docker
   app_port: 7860
   ---
   ```

4. **Settings → Variables and secrets → New secret:**
   - `GROQ_API_KEY` = your fresh Groq key.

5. The Space builds the Docker image (installs deps, bakes the models + seeds
   Qdrant — this first build takes several minutes). When it's "Running", test:
   - `https://<your-username>-aegismind.hf.space/health` → `{"status":"ok",...}`
   - `https://<your-username>-aegismind.hf.space/ready`  → `{"points":3,...}`

> Free Spaces sleep after inactivity; the first request after a nap is slow
> while it wakes — normal.

---

## Part B — Frontend on Netlify

1. https://app.netlify.com → **Add new site → Import an existing project** →
   pick your GitHub repo.

2. Netlify reads `netlify.toml` automatically (base = `frontend`, build =
   `npm run build`, publish = `dist`). If your repo nests the project deeper,
   set **Base directory** to the folder containing `frontend/` accordingly.

3. **Site settings → Environment variables → Add:**
   - `VITE_API_BASE` = `https://<your-username>-aegismind.hf.space`
     (your backend URL from Part A — no trailing slash).

4. **Deploy.** Netlify builds the React app and gives you a URL like
   `https://aegismind.netlify.app`. Open it and run a deep inspection.

---

## Part C — Lock down CORS (recommended)

Once you know your Netlify URL, restrict the backend to it:

- On the Space, add a variable `CORS_ORIGINS` = `https://aegismind.netlify.app`
  (comma-separate multiple origins). Leaving it unset defaults to `*`, which
  works but is open to any origin.

---

## Local Docker run (optional, if you have Docker)

```bash
cd secops-rag
docker build -t aegismind .
docker run -p 7860:7860 -e GROQ_API_KEY=your_key aegismind
# backend now at http://localhost:7860
```
For the frontend against it: `cd frontend && VITE_API_BASE=http://localhost:7860 npm run build && npm run preview`.

---

## Troubleshooting
| Symptom | Cause / fix |
|---------|-------------|
| Dashboard shows "Backend offline" | `VITE_API_BASE` wrong/missing, or the Space is asleep/not running. |
| Backend build fails on `GROQ_API_KEY` | The build uses a placeholder; the **runtime** secret must be set in Part A.4. |
| CORS error in browser console | Set `CORS_ORIGINS` on the Space to your exact Netlify URL (Part C). |
| First request very slow | Free Space waking from sleep, or first model load — subsequent requests are fast. |
| `/ready` shows `points: 0` | The image seeds Qdrant at build time; rebuild the Space. |
