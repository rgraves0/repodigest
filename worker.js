/**
 * TechAsia Repo Digest Worker (git.techasia.eu.org)
 * Public-safe GitHub Repo -> Single Complete .txt Digest (Cloudflare Worker)
 *
 * - Warm Gitingest-inspired UI with Light Mode & Dark Mode toggle
 * - Exclude / Include pattern filter (*.md, src/, etc.)
 * - "Include files under" size slider (10 kB -> 5 MB)
 * - Optional Private Repository checkbox -> user-supplied GitHub Token (never saved/logged)
 * - Output format switcher: Gitingest style or XML (<file>) style
 * - 1 subrequest per export (GitHub zipball proxy) -> Cloudflare Free Plan safe, zero truncation
 */

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/api/zip" && request.method === "POST") {
      return handleZipProxy(request);
    }

    if (url.pathname === "/favicon.ico") {
      return new Response(null, { status: 204 });
    }

    if (request.method === "GET") {
      return new Response(HTML_PAGE, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};

function parseGitHubRepo(rawUrl, branchOverride) {
  const input = (rawUrl || "").trim();
  if (!input) return null;

  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(input)) {
    const [owner, repo] = input.split("/");
    return {
      owner,
      repo: repo.replace(/\.git$/i, ""),
      branch: (branchOverride || "").trim(),
    };
  }

  let parsed;
  try {
    parsed = new URL(input.startsWith("http") ? input : `https://${input}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const allowedHosts = new Set([
    "github.com",
    "git1file.com",
    "gitingest.com",
    "git.techasia.eu.org",
  ]);
  if (!allowedHosts.has(host)) return null;

  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  let branch = (branchOverride || "").trim();

  if (!branch && parts[2] === "tree" && parts.length >= 4) {
    branch = parts.slice(3).join("/");
  }

  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return null;
  }

  return { owner, repo, branch };
}

async function handleZipProxy(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const info = parseGitHubRepo(body.repoUrl, body.branch);
  if (!info) {
    return jsonError(
      "Invalid URL. Example: https://github.com/rgraves0/Project-CD",
      400
    );
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const encodedBranch = info.branch
    ? "/" + info.branch.split("/").map(encodeURIComponent).join("/")
    : "";
  const ghUrl = `https://api.github.com/repos/${encodeURIComponent(info.owner)}/${encodeURIComponent(info.repo)}/zipball${encodedBranch}`;

  const headers = {
    "User-Agent": "TechAsia-CF-Worker",
    Accept: "application/vnd.github+json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let ghResp;
  try {
    ghResp = await fetch(ghUrl, {
      method: "GET",
      headers,
      redirect: "follow",
    });
  } catch (err) {
    return jsonError(`Failed to reach GitHub: ${err.message}`, 502);
  }

  if (!ghResp.ok) {
    if (ghResp.status === 404) {
      return jsonError(
        "Repository or branch not found. If it is private, check 'Private Repository' and enter your GitHub Token.",
        404
      );
    }
    if (ghResp.status === 401 || ghResp.status === 403) {
      const remaining = ghResp.headers.get("x-ratelimit-remaining");
      if (remaining === "0") {
        return jsonError(
          "GitHub API rate limit reached. Enter a GitHub Token under 'Private Repository' or try again later.",
          429
        );
      }
      return jsonError(
        "Access denied by GitHub. Check that your token has read access to this repository.",
        ghResp.status
      );
    }
    return jsonError(`GitHub returned HTTP ${ghResp.status}.`, ghResp.status);
  }

  return new Response(ghResp.body, {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "cache-control": "no-store",
      "x-repo-name": `${info.owner}-${info.repo}`,
      "x-repo-slug": `${info.owner}/${info.repo}`,
    },
  });
}

function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TechAsia — Prompt-friendly codebase</title>
  <script src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"></script>
  <style>
    :root, [data-theme="light"] {
      --bg: #fff9f2;
      --nav-bg: #fff9f2;
      --card: #fff0d4;
      --surface: #ffffff;
      --input-bg: #edf2ff;
      --text: #111111;
      --muted: #52525b;
      --border: #111111;
      --shadow: #111111;
      --brand-red: #dc2626;
      --accent: #f4b26b;
      --accent-hover: #ee9f4c;
      --chip-bg: #f6e1c1;
      --chip-hover: #f2cf9e;
      --slider-fill: #e11d48;
      --slider-track: #eadcb8;
      --code-bg: #ffffff;
      --ok: #15803d;
      --err: #dc2626;
      --spark-1: #fb7185;
      --spark-2: #6ee7b7;
      --spark-3: #34d399;
    }

    [data-theme="dark"] {
      --bg: #111318;
      --nav-bg: #151821;
      --card: #1d222e;
      --surface: #171a23;
      --input-bg: #0f1219;
      --text: #f3f4f6;
      --muted: #9ca3af;
      --border: #e5e7eb;
      --shadow: #000000;
      --brand-red: #fb7185;
      --accent: #f59e0b;
      --accent-hover: #d97706;
      --chip-bg: #2a3040;
      --chip-hover: #353d52;
      --slider-fill: #fb7185;
      --slider-track: #374151;
      --code-bg: #0d1016;
      --ok: #4ade80;
      --err: #f87171;
      --spark-1: #fb7185;
      --spark-2: #6ee7b7;
      --spark-3: #34d399;
    }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      transition: background 0.18s ease, color 0.18s ease;
    }

    header {
      background: var(--nav-bg);
      border-bottom: 2px solid var(--border);
      padding: 13px 20px;
    }
    .nav {
      max-width: 980px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      font-size: 1.45rem;
      font-weight: 900;
      letter-spacing: -0.03em;
      text-decoration: none;
      color: var(--text);
    }
    .brand span { color: var(--brand-red); }

    .nav-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .nav-tag {
      font-size: 0.84rem;
      color: var(--muted);
      font-weight: 600;
    }
    @media (max-width: 520px) {
      .nav-tag { display: none; }
    }
    .theme-btn {
      background: var(--chip-bg);
      color: var(--text);
      border: 2px solid var(--border);
      box-shadow: 2px 2px 0 var(--shadow);
      border-radius: 6px;
      padding: 5px 12px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
    }
    .theme-btn:hover { background: var(--chip-hover); }

    main {
      flex: 1;
      width: 100%;
      max-width: 820px;
      margin: 0 auto;
      padding: 46px 16px 64px;
    }

    .hero {
      position: relative;
      text-align: center;
      margin-bottom: 30px;
      padding: 0 24px;
    }
    .hero h1 {
      font-size: clamp(2.1rem, 5.5vw, 3.6rem);
      font-weight: 900;
      line-height: 1.04;
      letter-spacing: -0.035em;
      margin: 0 0 14px;
    }
    .hero p {
      margin: 0;
      color: var(--muted);
      font-size: 0.96rem;
      line-height: 1.5;
    }
    .spark {
      position: absolute;
      pointer-events: none;
    }
    .spark-left { left: 4%; top: -8px; }
    .spark-right { right: 5%; top: 52px; }
    @media (max-width: 600px) {
      .spark-left, .spark-right { display: none; }
    }

    .card-shell {
      position: relative;
    }
    .card {
      background: var(--card);
      border: 2.5px solid var(--border);
      border-radius: 10px;
      box-shadow: 6px 6px 0 var(--shadow);
      padding: 24px 22px 20px;
      margin-bottom: 24px;
    }
    .spark-card {
      position: absolute;
      left: -34px;
      bottom: 22px;
      pointer-events: none;
    }
    @media (max-width: 900px) {
      .spark-card { display: none; }
    }

    .top-row {
      display: flex;
      gap: 12px;
      align-items: stretch;
      margin-bottom: 18px;
    }
    @media (max-width: 600px) {
      .top-row { flex-direction: column; }
    }
    .url-input {
      flex: 1;
      background: var(--input-bg);
      color: var(--text);
      border: 2.5px solid var(--border);
      border-radius: 6px;
      padding: 13px 14px;
      font-size: 0.96rem;
      font-weight: 600;
      outline: none;
    }
    .ingest-btn {
      background: var(--accent);
      color: #111111;
      border: 2.5px solid var(--border);
      border-radius: 6px;
      box-shadow: 3px 3px 0 var(--shadow);
      padding: 12px 26px;
      font-size: 0.96rem;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
      transition: transform 0.08s ease, box-shadow 0.08s ease, background 0.15s ease;
    }
    .ingest-btn:hover:not(:disabled) { background: var(--accent-hover); }
    .ingest-btn:active:not(:disabled) { transform: translate(2px, 2px); box-shadow: 1px 1px 0 var(--shadow); }
    .ingest-btn:disabled { opacity: 0.6; cursor: not-allowed; }

    .controls-row {
      display: grid;
      grid-template-columns: 1.25fr 1fr auto;
      gap: 16px;
      align-items: center;
      margin-bottom: 16px;
    }
    @media (max-width: 720px) {
      .controls-row { grid-template-columns: 1fr; }
    }

    .pattern-box {
      display: flex;
      border: 2px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
      background: var(--input-bg);
    }
    .pattern-box select {
      background: var(--surface);
      color: var(--text);
      border: none;
      border-right: 2px solid var(--border);
      padding: 8px 10px;
      font-size: 0.85rem;
      font-weight: 700;
      outline: none;
      cursor: pointer;
    }
    .pattern-box input {
      flex: 1;
      background: transparent;
      color: var(--text);
      border: none;
      padding: 8px 10px;
      font-size: 0.85rem;
      outline: none;
      min-width: 0;
    }

    .slider-wrap {
      font-size: 0.82rem;
      color: var(--text);
    }
    .slider-wrap label {
      display: block;
      margin-bottom: 6px;
      font-weight: 600;
    }
    .slider-wrap input[type="range"] {
      width: 100%;
      accent-color: var(--slider-fill);
      cursor: pointer;
    }

    .priv-check {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.86rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .priv-check input {
      width: 17px;
      height: 17px;
      accent-color: var(--slider-fill);
      cursor: pointer;
    }

    .private-panel {
      display: grid;
      grid-template-columns: 1.4fr 0.6fr;
      gap: 12px;
      padding: 12px;
      margin-bottom: 14px;
      border: 2px dashed var(--border);
      border-radius: 6px;
      background: var(--surface);
    }
    @media (max-width: 600px) {
      .private-panel { grid-template-columns: 1fr; }
    }
    .private-panel label {
      display: block;
      font-size: 0.78rem;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .private-panel input {
      width: 100%;
      padding: 8px 10px;
      border: 2px solid var(--border);
      border-radius: 5px;
      background: var(--input-bg);
      color: var(--text);
      font-size: 0.85rem;
      outline: none;
    }

    .examples-label {
      font-size: 0.8rem;
      color: var(--muted);
      margin-bottom: 8px;
      font-weight: 600;
    }
    .examples {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip-btn {
      background: var(--chip-bg);
      color: var(--text);
      border: 2px solid var(--border);
      border-radius: 6px;
      box-shadow: 2px 2px 0 var(--shadow);
      padding: 6px 12px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
    }
    .chip-btn:hover { background: var(--chip-hover); }

    .status {
      margin-top: 12px;
      font-size: 0.88rem;
      font-weight: 700;
      min-height: 18px;
    }
    .status.ok { color: var(--ok); }
    .status.error { color: var(--err); }

    .under-note {
      text-align: center;
      font-size: 0.8rem;
      color: var(--muted);
      margin: -10px 0 26px;
    }
    .under-note code {
      background: var(--chip-bg);
      padding: 1px 6px;
      border-radius: 4px;
      color: var(--text);
      font-weight: 600;
    }

    .result-card {
      background: var(--surface);
      border: 2.5px solid var(--border);
      border-radius: 10px;
      box-shadow: 6px 6px 0 var(--shadow);
      padding: 20px;
    }
    .result-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 14px;
    }
    .repo-slug {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 1.15rem;
      font-weight: 800;
    }
    .fmt-toggle {
      display: inline-flex;
      border: 2px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
    }
    .fmt-btn {
      background: var(--bg);
      color: var(--text);
      border: none;
      padding: 5px 11px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
    }
    .fmt-btn.active {
      background: var(--accent);
      color: #111111;
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    @media (max-width: 600px) {
      .stats-grid { grid-template-columns: repeat(2, 1fr); }
    }
    .stat {
      border: 2px solid var(--border);
      border-radius: 6px;
      background: var(--bg);
      padding: 10px 12px;
    }
    .stat .lbl { font-size: 0.74rem; color: var(--muted); font-weight: 600; }
    .stat .val { font-size: 1.15rem; font-weight: 800; margin-top: 2px; }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }
    .dl-btn {
      flex: 1;
      min-width: 170px;
      background: var(--accent);
      color: #111111;
      border: 2px solid var(--border);
      border-radius: 6px;
      box-shadow: 3px 3px 0 var(--shadow);
      padding: 11px 16px;
      font-size: 0.92rem;
      font-weight: 800;
      cursor: pointer;
    }
    .dl-btn:hover { background: var(--accent-hover); }
    .copy-btn {
      flex: 1;
      min-width: 170px;
      background: var(--input-bg);
      color: var(--text);
      border: 2px solid var(--border);
      border-radius: 6px;
      box-shadow: 3px 3px 0 var(--shadow);
      padding: 11px 16px;
      font-size: 0.92rem;
      font-weight: 800;
      cursor: pointer;
    }

    .tree-label {
      display: block;
      font-size: 0.8rem;
      font-weight: 700;
      margin-bottom: 6px;
    }
    pre.tree {
      background: var(--code-bg);
      border: 2px solid var(--border);
      border-radius: 6px;
      padding: 12px;
      max-height: 290px;
      overflow: auto;
      font-size: 0.78rem;
      line-height: 1.48;
      margin: 0;
      white-space: pre;
    }
    footer {
      background: var(--nav-bg);
      border-top: 2px solid var(--border);
      text-align: center;
      padding: 18px 20px;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--muted);
    }
    footer strong { color: var(--text); font-weight: 800; }
    footer span { color: var(--brand-red); }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header>
    <div class="nav">
      <a class="brand" href="/">Tech<span>Asia</span></a>
      <div class="nav-actions">
        <span class="nav-tag">Zero Truncation</span>
        <button id="themeToggle" class="theme-btn" type="button">🌙 Dark</button>
      </div>
    </div>
  </header>

  <main>
    <section class="hero">
      <svg class="spark spark-left" width="56" height="56" viewBox="0 0 64 64" fill="none">
        <path d="M28 6C28 20 34 26 48 26C34 26 28 32 28 46C28 32 22 26 8 26C22 26 28 20 28 6Z" fill="var(--spark-1)" stroke="var(--border)" stroke-width="2.5"/>
        <path d="M14 44C14 49 16 51 21 51C16 51 14 53 14 58C14 53 12 51 7 51C12 51 14 49 14 44Z" fill="var(--bg)" stroke="var(--border)" stroke-width="2"/>
      </svg>

      <h1>Prompt-friendly<br/>codebase</h1>
      <p>
        Turn any GitHub repository into a complete single <code>.txt</code> digest.<br/>
        All extraction runs in your browser — no truncation, no saved tokens.
      </p>

      <svg class="spark spark-right" width="52" height="52" viewBox="0 0 64 64" fill="none">
        <path d="M26 12C26 23 30 27 41 27C30 27 26 31 26 42C26 31 22 27 11 27C22 27 26 23 26 12Z" fill="var(--spark-2)" stroke="var(--border)" stroke-width="2.3"/>
        <path d="M46 36C46 42 49 45 55 45C49 45 46 48 46 54C46 48 43 45 37 45C43 45 46 42 46 36Z" fill="var(--bg)" stroke="var(--border)" stroke-width="2"/>
      </svg>
    </section>

    <div class="card-shell">
      <svg class="spark-card" width="50" height="50" viewBox="0 0 64 64" fill="none">
        <path d="M32 6C32 22 38 28 54 28C38 28 32 34 32 50C32 34 26 28 10 28C26 28 32 22 32 6Z" fill="var(--spark-3)" stroke="var(--border)" stroke-width="2.5"/>
      </svg>

      <section class="card">
        <div class="top-row">
          <input id="repoUrl" class="url-input" type="text" placeholder="https://github.com/owner/repo" />
          <button id="exportBtn" class="ingest-btn" type="button">Ingest</button>
        </div>

        <div class="controls-row">
          <div class="pattern-box">
            <select id="patternMode">
              <option value="exclude">Exclude</option>
              <option value="include">Include</option>
            </select>
            <input id="patterns" type="text" placeholder="*.md, src/, tests/" />
          </div>

          <div class="slider-wrap">
            <label for="sizeSlider">Include files under: <strong id="sizeLabel">2 MB</strong></label>
            <input id="sizeSlider" type="range" min="0" max="8" step="1" value="7" />
          </div>

          <label class="priv-check">
            <input id="privateToggle" type="checkbox" />
            Private Repository
          </label>
        </div>

        <div id="privatePanel" class="private-panel hidden">
          <div>
            <label for="token">GitHub Token (only sent for this request — never saved)</label>
            <input id="token" type="password" placeholder="ghp_... or github_pat_..." autocomplete="off" />
          </div>
          <div>
            <label for="branch">Branch (optional)</label>
            <input id="branch" type="text" placeholder="main" />
          </div>
        </div>

        <div class="examples-label">Try these example repositories:</div>
        <div class="examples">
          <button class="chip-btn" type="button" data-repo="https://github.com/cyclotruc/gitingest">Gitingest</button>
          <button class="chip-btn" type="button" data-repo="https://github.com/tiangolo/fastapi">FastAPI</button>
          <button class="chip-btn" type="button" data-repo="https://github.com/pallets/flask">Flask</button>
          <button class="chip-btn" type="button" data-repo="https://github.com/rgraves0/Project-CD">Project-CD</button>
        </div>

        <div id="status" class="status"></div>
      </section>
    </div>

    <p class="under-note">
      Open <code>git.techasia.eu.org/owner/repo</code> directly to auto-ingest any repo.
    </p>

    <section id="resultCard" class="result-card hidden">
      <div class="result-top">
        <div class="repo-slug" id="repoSlug">owner/repo</div>
        <div class="fmt-toggle">
          <button class="fmt-btn active" type="button" data-fmt="gitingest">Gitingest (.txt)</button>
          <button class="fmt-btn" type="button" data-fmt="xml">XML (&lt;file&gt;)</button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat"><div class="lbl">Processed Files</div><div class="val" id="statFiles">0</div></div>
        <div class="stat"><div class="lbl">Ignored Files</div><div class="val" id="statSkipped">0</div></div>
        <div class="stat"><div class="lbl">Total Lines</div><div class="val" id="statLines">0</div></div>
        <div class="stat"><div class="lbl">Est. Tokens</div><div class="val" id="statTokens">0</div></div>
      </div>

      <div class="actions">
        <button id="downloadBtn" class="dl-btn" type="button">⬇ Download Full .txt</button>
        <button id="copyBtn" class="copy-btn" type="button">📋 Copy All Text</button>
      </div>

      <label class="tree-label">Directory Structure &amp; Ignored Summary</label>
      <pre id="treePreview" class="tree"></pre>
    </section>
  </main>

  <footer>
    Designed &amp; Developed by <strong>Tech<span>Asia</span></strong> &copy; 2026
  </footer>

  <script>
    const SIZE_STEPS = [
      { label: "10 kB", bytes: 10 * 1024 },
      { label: "25 kB", bytes: 25 * 1024 },
      { label: "50 kB", bytes: 50 * 1024 },
      { label: "100 kB", bytes: 100 * 1024 },
      { label: "250 kB", bytes: 250 * 1024 },
      { label: "500 kB", bytes: 500 * 1024 },
      { label: "1 MB", bytes: 1024 * 1024 },
      { label: "2 MB", bytes: 2 * 1024 * 1024 },
      { label: "5 MB", bytes: 5 * 1024 * 1024 },
    ];

    const SKIP_DIRS = new Set([
      "node_modules", ".git", "__pycache__", "venv", ".venv", "env",
      "dist", "build", ".next", ".nuxt", "target", "vendor", "DOWNLOADS", ".pytest_cache"
    ]);
    const BINARY_EXTS = new Set([
      ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz", ".tif", ".tiff",
      ".mp3", ".flac", ".wav", ".m4a", ".ogg", ".opus", ".aac", ".mp4", ".mkv", ".mov", ".avi", ".webm",
      ".zip", ".tar", ".gz", ".bz2", ".xz", ".7z", ".rar",
      ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
      ".woff", ".woff2", ".ttf", ".otf", ".eot",
      ".exe", ".dll", ".so", ".dylib", ".bin", ".class", ".pyc", ".pyo", ".o", ".a", ".wasm",
      ".db", ".sqlite", ".sqlite3", ".parquet", ".pickle", ".pkl", ".pt", ".pth", ".onnx"
    ]);

    const $ = (id) => document.getElementById(id);
    let currentFormat = "gitingest";
    let lastData = null;

    // Theme persistence
    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      $("themeToggle").textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
      try { localStorage.setItem("techasia_theme", theme); } catch {}
    }
    const savedTheme = (() => {
      try { return localStorage.getItem("techasia_theme"); } catch { return null; }
    })();
    applyTheme(savedTheme === "dark" ? "dark" : "light");

    $("themeToggle").addEventListener("click", () => {
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
    });

    // Size slider label
    $("sizeSlider").addEventListener("input", () => {
      const idx = Number($("sizeSlider").value);
      $("sizeLabel").textContent = SIZE_STEPS[idx].label;
    });

    // Private repo checkbox toggle
    $("privateToggle").addEventListener("change", () => {
      $("privatePanel").classList.toggle("hidden", !$("privateToggle").checked);
    });

    // Format toggle
    document.querySelectorAll(".fmt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".fmt-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentFormat = btn.getAttribute("data-fmt");
        if (lastData) updateRenderedOutput();
      });
    });

    // Example buttons
    document.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("repoUrl").value = btn.getAttribute("data-repo");
        $("exportBtn").click();
      });
    });

    $("repoUrl").addEventListener("keydown", (e) => {
      if (e.key === "Enter") $("exportBtn").click();
    });

    function setStatus(msg, type = "") {
      const el = $("status");
      el.textContent = msg;
      el.className = "status" + (type ? " " + type : "");
    }

    function globToRegex(pattern) {
      const esc = pattern.replace(/[.+^$}{()|[\\]\\\\]/g, "\\\\$&");
      const rx = esc.replace(/\\*/g, ".*").replace(/\\?/g, ".");
      if (pattern.endsWith("/")) return new RegExp("^" + rx + ".*$", "i");
      if (!pattern.includes("/")) return new RegExp("(^|/)" + rx + "($|/)", "i");
      return new RegExp("^" + rx + "$", "i");
    }

    function parsePatterns(raw) {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map(globToRegex);
    }

    function isLikelyBinary(bytes) {
      const len = Math.min(bytes.length, 4096);
      for (let i = 0; i < len; i++) {
        if (bytes[i] === 0) return true;
      }
      return false;
    }

    function shouldSkip(relPath, mode, regexList) {
      const parts = relPath.split("/");
      const filename = parts[parts.length - 1];
      const lower = filename.toLowerCase();

      for (let i = 0; i < parts.length - 1; i++) {
        if (SKIP_DIRS.has(parts[i])) return true;
      }
      if (lower === ".env" || (lower.startsWith(".env.") && lower !== ".env.example")) {
        return true;
      }
      const dot = lower.lastIndexOf(".");
      if (dot !== -1 && BINARY_EXTS.has(lower.slice(dot))) return true;

      if (regexList.length > 0) {
        const matched = regexList.some((r) => r.test(relPath));
        if (mode === "exclude" && matched) return true;
        if (mode === "include" && !matched) return true;
      }
      return false;
    }

    function buildOutputText(data, fmt) {
      if (fmt === "xml") {
        const body = data.files
          .map((f) => '<file name="' + f.path + '">\\n' + f.content + '\\n</file>\\n')
          .join("");
        return (
          '<source type="github_repository" repo="' + data.repoSlug + '" files="' + data.files.length + '">\\n' +
          body +
          "</source>\\n"
        );
      }
      const sep = "================================================";
      const treeBlock =
        "Repository: " + data.repoSlug + "\\n" +
        "Files analyzed: " + data.files.length + "\\n" +
        "Total lines: " + data.totalLines.toLocaleString() + "\\n\\n" +
        "Directory structure:\\n" +
        data.files.map((f) => "├── " + f.path).join("\\n") + "\\n\\n";
      const fileBlocks = data.files
        .map((f) => sep + "\\nFILE: " + f.path + "\\n" + sep + "\\n" + f.content + "\\n\\n")
        .join("");
      return treeBlock + fileBlocks;
    }

    function updateRenderedOutput() {
      const text = buildOutputText(lastData, currentFormat);
      lastData.latestText = text;
      $("statTokens").textContent = Math.round(text.length / 4).toLocaleString();
    }

    $("exportBtn").addEventListener("click", async () => {
      const repoUrl = $("repoUrl").value.trim();
      const isPrivate = $("privateToggle").checked;
      const token = isPrivate ? $("token").value.trim() : "";
      const branch = isPrivate ? $("branch").value.trim() : "";
      const maxBytes = SIZE_STEPS[Number($("sizeSlider").value)].bytes;
      const mode = $("patternMode").value;
      const regexList = parsePatterns($("patterns").value);

      if (!repoUrl) {
        return setStatus("Please enter a GitHub repository URL.", "error");
      }

      $("exportBtn").disabled = true;
      $("resultCard").classList.add("hidden");
      setStatus("Fetching repository archive from GitHub...");

      try {
        const resp = await fetch("/api/zip", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ repoUrl, branch, token }),
        });

        if (!resp.ok) {
          let errMsg = "HTTP " + resp.status;
          try {
            const j = await resp.json();
            if (j && j.error) errMsg = j.error;
          } catch {}
          throw new Error(errMsg);
        }

        const repoName = resp.headers.get("x-repo-name") || "repo";
        const repoSlug = resp.headers.get("x-repo-slug") || repoName;

        setStatus("Extracting & building complete digest in browser...");
        const buf = await resp.arrayBuffer();
        const zip = await JSZip.loadAsync(buf);

        const entries = Object.values(zip.files)
          .filter((f) => !f.dir)
          .sort((a, b) => a.name.localeCompare(b.name));

        const files = [];
        const skipped = [];
        const decoder = new TextDecoder("utf-8", { fatal: false });
        let totalLines = 0;

        for (const entry of entries) {
          const slashIdx = entry.name.indexOf("/");
          const relPath = slashIdx >= 0 ? entry.name.slice(slashIdx + 1) : entry.name;
          if (!relPath) continue;

          if (shouldSkip(relPath, mode, regexList)) {
            skipped.push(relPath);
            continue;
          }

          const rawBytes = await entry.async("uint8array");
          if (rawBytes.length > maxBytes || isLikelyBinary(rawBytes)) {
            skipped.push(relPath);
            continue;
          }

          const content = decoder.decode(rawBytes);
          totalLines += content.length ? content.split("\\n").length : 0;
          files.push({ path: relPath, content });
        }

        lastData = {
          repoName,
          repoSlug,
          files,
          skipped,
          totalLines,
          latestText: "",
        };

        $("repoSlug").textContent = repoSlug;
        $("statFiles").textContent = files.length.toLocaleString();
        $("statSkipped").textContent = skipped.length.toLocaleString();
        $("statLines").textContent = totalLines.toLocaleString();
        updateRenderedOutput();

        $("treePreview").textContent =
          files.map((f) => "├── " + f.path).join("\\n") +
          (skipped.length
            ? "\\n\\n--- Ignored (" + skipped.length + " files) ---\\n" +
              skipped.slice(0, 40).join("\\n") +
              (skipped.length > 40 ? "\\n...and more" : "")
            : "");

        $("resultCard").classList.remove("hidden");
        setStatus("Done! Ready to download complete .txt file.", "ok");
      } catch (err) {
        setStatus(err.message || "Failed to ingest repository.", "error");
      } finally {
        $("exportBtn").disabled = false;
      }
    });

    $("downloadBtn").addEventListener("click", () => {
      if (!lastData || !lastData.latestText) return;
      const blob = new Blob([lastData.latestText], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = lastData.repoName + "-digest.txt";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });

    $("copyBtn").addEventListener("click", async () => {
      if (!lastData || !lastData.latestText) return;
      try {
        await navigator.clipboard.writeText(lastData.latestText);
        const btn = $("copyBtn");
        const old = btn.textContent;
        btn.textContent = "✅ Copied!";
        setTimeout(() => (btn.textContent = old), 1800);
      } catch {
        setStatus("Clipboard copy failed — please use Download Full .txt.", "error");
      }
    });

    // Auto-ingest when opened via URL shortcut:
    // e.g. https://git.techasia.eu.org/rgraves0/Project-CD
    (function autoLoadFromPath() {
      let rawPath = decodeURIComponent(window.location.pathname || "").replace(/^\\/+|\\/+$/g, "");
      if (!rawPath || rawPath === "index.html") return;

      if (/^https?:\\/\\//i.test(rawPath)) {
        $("repoUrl").value = rawPath;
        $("exportBtn").click();
        return;
      }

      const parts = rawPath.split("/").filter(Boolean);
      if (parts.length >= 2) {
        const owner = parts[0];
        const repo = parts[1].replace(/\\.git$/i, "");
        $("repoUrl").value = "https://github.com/" + owner + "/" + repo;
        if (parts[2] === "tree" && parts.length >= 4) {
          $("privateToggle").checked = true;
          $("privatePanel").classList.remove("hidden");
          $("branch").value = parts.slice(3).join("/");
        }
        $("exportBtn").click();
      }
    })();
  </script>
</body>
</html>`;
