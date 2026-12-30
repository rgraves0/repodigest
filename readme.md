# TechAsia Repo Digest

Turn any GitHub repository into a complete, prompt-friendly `.txt` or XML (`<file>`) digest — **with zero truncation**. Runs as a single-file **Cloudflare Worker** and extracts everything directly in the browser.

Live demo: [git.techasia.eu.org](https://git.techasia.eu.org)

## Features

- **Zero Truncation** — Exports entire repositories without artificial character caps.
- **Cloudflare Free Plan Friendly** — Uses **1 subrequest per export** (GitHub `zipball` proxy) and handles unzipping/formatting client-side with [JSZip](https://www.google.com/search?q=https%3A%2F%2Fstuk.github.io%2Fjszip%2F).
- **Public-Safe Private Repo Support** — No server-side `GITHUB_TOKEN` is stored. Users can check **Private Repository** and supply their own token per request (sent via `POST` body only, never saved or logged).
- **Smart Filtering**
  - **Exclude / Include** glob pattern filter (e.g. `*.md, src/, tests/`)
  - **Include files under** size slider (`10 kB` – `5 MB`)
  - Automatic skipping of binary files, `.env` files, and common heavy folders (`node_modules`, `.git`, `__pycache__`, `venv`, `dist`, `build`, etc.)
- **Dual Output Formats** — Switch instantly between **Gitingest (`.txt`)** style and **XML (`<file>`)** style.
- **URL Shortcut Routing** — Open `https://git.techasia.eu.org/owner/repo` directly to auto-ingest any repository (also supports `/tree/<branch>`).
- **Light & Dark Mode** — Persistent theme toggle saved in `localStorage`.

## Recommended Repository Structure

```text
.
├── worker.js        # Single-file Cloudflare Worker (backend proxy + UI)
├── README.md        # Documentation
└── wrangler.toml    # Optional, if deploying with Wrangler CLI
```

## Quick Deploy

### Option 1: Cloudflare Dashboard (Fastest)

1. Go to **Cloudflare Dashboard → Workers & Pages → Create Worker**.
2. Open **Edit code**, paste the full contents of `worker.js`, and click **Deploy**.
3. *(Optional)* Attach a custom domain under **Settings → Domains & Routes**.

### Option 2: Wrangler CLI

Create a `wrangler.toml` file in the repo root:

```toml
name = "techasia-repo-digest"
main = "worker.js"
compatibility_date = "2026-01-01"
```

Then deploy:

```bash
npm install -g wrangler
wrangler login
wrangler deploy
```

## Usage

1. Open your Worker URL and paste any GitHub repository URL (`https://github.com/owner/repo` or `owner/repo`).
2. *(Optional)* Configure **Exclude / Include** patterns and the **Include files under** size limit.
3. *(Optional)* For private repositories or higher GitHub API rate limits, check **Private Repository** and paste a GitHub Personal Access Token (read-only access).
4. Click **Ingest**, choose `.txt` or XML format, then **Download Full .txt** or **Copy All Text**.

### Direct URL Shortcut

```text
https://git.techasia.eu.org/<owner>/<repo>
https://git.techasia.eu.org/<owner>/<repo>/tree/<branch>
```

Example:

```text
https://git.techasia.eu.org/rgraves0/Project-CD
```

## Privacy & Security

- This Worker stores **no credentials, no repositories, and no logs**.
- When a user supplies a GitHub token for a private repo, it is only forwarded in memory to `api.github.com` for that single request.
- All archive extraction and text assembly run locally inside the user's browser.
- `.env` files (except `.env.example`) are automatically excluded to reduce accidental secret exposure.

## License

MIT — feel free to fork and self-host.

---

Designed & Developed by **TechAsia** © 2026
