# Plan Dashboard

Lightweight browser-based management console for Airein plans, templates, and configuration.

## Quick Start

```bash
bash ~/.airein/dashboard/start.sh
# or from airein source checkout:
node dashboard/server.js
```

Opens automatically at `http://localhost:3456`. Background + LAN: `bash ~/.airein/dashboard/start.sh --bg --lan`.

### Options

| Flag | Default | Description |
|------|---------|-------------|
| `--port` | 3456 | HTTP port |
| `--help` | | Show usage |
| `--auth` | off | Enable password → token gate (also set `DASHBOARD_AUTH_PASSWORD`) |

### Password gate (opt-in)

Auth is **off by default** — a password alone does **not** enable the gate. Enable only when exposing the panel (public host / untrusted network). You need **both** an explicit switch and a password:

| Switch (any one) | Password |
|------------------|----------|
| `--auth` CLI / `start.sh --auth` | `DASHBOARD_AUTH_PASSWORD` |
| `DASHBOARD_AUTH=1` (or `true` / `yes` / `on`) | or `config.json` → `dashboard.auth.password` |
| `config.json` → `dashboard.auth.enabled: true` | |

```bash
export DASHBOARD_AUTH_PASSWORD='your-pass'
bash ~/.airein/dashboard/start.sh --bg --auth
# equivalent:
# DASHBOARD_AUTH=1 DASHBOARD_AUTH_PASSWORD='...' node server.js --auth
```

`~/.airein/dashboard/config.json` example:

```json
{
  "dashboard": {
    "auth": {
      "enabled": true,
      "password": "your-pass",
      "ttlSeconds": 604800
    }
  }
}
```

Login via UI or `POST /api/auth/login` `{ "password": "..." }` → HMAC token (HttpOnly Cookie + `Authorization: Bearer`). TTL default 7 days (`DASHBOARD_AUTH_TTL_SECONDS` / `ttlSeconds`). Logout: UI button or `POST /api/auth/logout`. Unauthenticated `/api/*` → `401`.

## Features

### Project Discovery

Projects are discovered automatically from:

1. **`~/.airein/dashboard/projects.json`** — written by `init-project` (`dashboard-projects.js register`); primary source
2. **`~/.claude/projects/`** — CC-registered projects (fallback)
3. **Optional `scanDirs`** — legacy/advanced only; most users do not need this

Example `~/.airein/dashboard/config.json` (optional — only for LAN hosts or legacy scan):

```json
{
  "kernelRoot": "/Users/you/.airein",
  "dashboard": {
    "allowedHosts": ["my-host.local"]
  }
}
```

Manual register / list:

```bash
node ~/.airein/scripts/lib/dashboard-projects.js register /path/to/project
node ~/.airein/scripts/lib/dashboard-projects.js list
node ~/.airein/scripts/lib/dashboard-projects.js prune   # remove stale paths from projects.json
```

Or use the **Tools** page in the dashboard (`#/tools`): view registry, register/unregister paths, prune stale entries.

### Tools (Project Registry)

Manage `projects.json` from the UI without CLI:

- View all registered paths and **OK / Missing** status (deleted dirs are hidden from the project list but remain in the file until pruned)
- Register a new absolute path
- Remove a single entry
- **Prune stale** — delete rows whose directories no longer exist

`bash start.sh --lan` binds `0.0.0.0` and **automatically allows** hostname + local IPv4 addresses in Host/Origin checks (no manual `allowedHosts` required for LAN access).

### Plan Management

- **View plans** — progress, requirements, design, tasks documents
### Document viewing

- Markdown is rendered client-side (`public/md-render.js`).
- Fenced ` ```mermaid ` blocks are painted with [Mermaid](https://mermaid.js.org/) loaded from jsDelivr CDN (no npm dependency). Offline or CDN failure → diagram source remains visible as text inside `.mermaid`.
- **Create plans** — choose name and pipeline (s-feature / m-feature / l-feature / hotfix / …)
- **Approve phases** — pipeline visualization with approval buttons that enforce per-pipeline doc rules

### Template Management

- Browse all templates in the airein `templates/` directory
- View and edit template files inline
- JSON templates are validated before saving

### Configuration

Per-project `quality.json` editing with structured form controls (read/write canonical **`.airein/config/quality.json`**, legacy `.claude/config/` read-only fallback):
- Test Guard (enabled, mode)
- Approval Guard (mode)
- Plan Gate (mode, requireActiveTask)
- Test Coverage (minRatio, minSourceFiles, functionThreshold)
- Blocking (testFailure, lowCoverage, buildFailure, untestedSource)
- Flow Control (perTaskReview, worktreeIsolation)
- Airein Log (enabled, level, retentionDays)
- Self-Learning (enabled, promotionThreshold)

Each field shows its default value. Only customized fields are persisted.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Frontend SPA |
| GET | `/api/projects` | List discovered projects |
| GET | `/api/projects/:id/plans` | List plans for a project |
| GET | `/api/projects/:id/plans/:planId` | Plan details with all documents |
| GET/PUT | `/api/projects/:id/plans/:planId/:doc` | Get/save a document (progress, requirements, design, tasks) |
| POST | `/api/projects/:id/plans/:planId/approve` | Approve a phase |
| POST | `/api/projects/:id/plans` | Create a new plan |
| GET | `/api/templates` | List all templates |
| GET/PUT | `/api/templates/*path` | Get/save a template |
| GET/PUT | `/api/projects/:id/config` | Get/save project configuration |
| GET | `/api/tools/registry` | List registry entries (includes missing paths) |
| POST | `/api/tools/registry/register` | Register `{ "path": "..." }` |
| POST | `/api/tools/registry/unregister` | Unregister `{ "path": "..." }` |
| POST | `/api/tools/registry/prune` | Remove stale paths from `projects.json` |

## Architecture

- **Zero npm dependencies** — Node.js built-in `http` module
- **Single HTML file** — embedded CSS + JS, no build step
- **Hash-based routing** — client-side SPA
- **Reuses airein libraries** — `plan-parser.js`, `quality-config.js`, `utils.js`

## File Structure

```
dashboard/
├── server.js          # HTTP server + API routes
├── public/
│   └── index.html     # Frontend SPA
├── test/
│   └── server.test.js # API endpoint tests
└── README.md          # This file
```
